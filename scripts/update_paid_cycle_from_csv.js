/**
 * Reads a CSV (e.g. approved_for_payment.csv), matches real_beneficiaries by bankName + accountNo,
 * updates real_intervention_beneficiaries.paidCycle and total_amount_paid for a given reliefId.
 * Creates missing real_beneficiaries (and intervention links) when the CSV row is valid but no DB row exists.
 *
 * TrancheStatus -> paidCycle (payments already received):
 *   EligibleForFirstTranche  -> 0
 *   EligibleForSecondTranche -> 1
 *   EligibleForThirdTranche  -> 2
 *
 * Legacy strings (older files):
 *   FirstSecondThird -> 3, FirstSecond -> 2, (single tranche implied) -> 1
 *
 * Usage:
 *   node scripts/update_paid_cycle_from_csv.js approved_for_payment.csv --reliefId=37
 *   node scripts/update_paid_cycle_from_csv.js file.csv --reliefId=37 --flushSize=5000 --sqlChunk=1000
 *
 * If bankName+accountNo is not in real_beneficiaries, a row is created (same field mapping as
 * sync_bi_from_csv_tranche), then real_intervention_beneficiaries is inserted or updated.
 *
 * Also updates **real_beneficiaries.stateOfResidence** and **stateOfOrigin** from CSV `State` (and
 * **cityOfResidence** from `LGA` when present) so GET filters on `stateOfResidence` match the file.
 * Re-running sync alone does **not** fix existing rows — use this script to repair.
 */

const path = require('path');

process.env.NODE_ENV = 'development';
process.env.DB_NAME = 'ncto';

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const fs = require('fs');
const { parse } = require('csv-parse');
const { performance } = require('perf_hooks');

const { sequelize } = require('../src/config/database');
const { association } = require('../src/models');
const { RealBeneficiary } = require('../src/models/real_beneficiary.model');
const { RealInterventionBeneficiary } = require('../src/models/realnctoInterventionBeneficiary.model');
const { getRemitaCodeForBankName } = require('../src/utils/remitaBankCodeResolver');
const {
  PENDING_FLUSH_SIZE,
  SQL_UPDATE_CHUNK,
} = require('../src/constants/tagUploadProcessing');
const { countExpectedRows } = require('../src/services/approvedPaymentUpload.service');

const AMOUNT_PER_TRANCHE = 25000;

function normalizeString(value) {
  const s = value == null ? '' : String(value).trim();
  return s.length ? s : null;
}

function normalizeBankName(value) {
  return normalizeString(value)?.replace(/"/g, '') || null;
}

function normalizeAccountNo(value) {
  const raw = normalizeString(value);
  const digits = raw ? raw.replace(/[^\d]/g, '') : null;
  return digits && digits.length ? digits : null;
}

function makeKey(bankName, accountNo) {
  const b = (bankName || '').trim().toLowerCase();
  const a = (accountNo || '').trim();
  return `${b}|${a}`;
}

function normalizeHeaderKey(key) {
  const s = key == null ? '' : String(key);
  return s
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function pickField(record, candidates) {
  if (!record || typeof record !== 'object') return undefined;
  for (const c of candidates) {
    if (record[c] != null && String(record[c]).length) return record[c];
  }
  const normMap = new Map();
  for (const k of Object.keys(record)) {
    normMap.set(normalizeHeaderKey(k), k);
  }
  for (const c of candidates) {
    const nk = normalizeHeaderKey(c);
    const realKey = normMap.get(nk);
    if (realKey != null) return record[realKey];
  }
  return undefined;
}

/**
 * @returns {number|null} paidCycle or null if not recognised
 */
function trancheStatusToPaidCycle(raw) {
  const v = String(raw == null ? '' : raw).trim();
  if (v === 'EligibleForFirstTranche') return 0;
  if (v === 'EligibleForSecondTranche') return 1;
  if (v === 'EligibleForThirdTranche') return 2;
  if (v === 'FirstSecondThird') return 3;
  if (v === 'FirstSecond') return 2;
  return null;
}

/** Fallback when TrancheStatus column missing or different (some exports use PaymentStatus only). */
function paymentStatusToPaidCycle(raw) {
  const v = String(raw == null ? '' : raw).trim();
  if (v === 'First' || v === '1' || v === 'first') return 0;
  if (v === 'Second' || v === '2' || v === 'second') return 1;
  if (v === 'Third' || v === '3' || v === 'third') return 2;
  return null;
}

function totalAmountForPaidCycle(paidCycle) {
  return Math.max(0, paidCycle) * AMOUNT_PER_TRANCHE;
}

/** INTEGER age column — dates in CSV → null (same as sync script). */
function normalizeAgeForDb(value) {
  const s = value == null ? '' : String(value).trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return null;
  if (/^\d{1,2}\/\d{1,2}\/\d{4}/.test(s)) return null;
  const n = parseInt(s, 10);
  if (!Number.isFinite(n)) return null;
  if (n < 0 || n > 150) return null;
  return n;
}

function extractStateFieldsFromRecord(record) {
  const state = normalizeString(pickField(record, ['State']));
  const lga = normalizeString(pickField(record, ['LGA']));
  return {
    stateOfOrigin: state,
    stateOfResidence: state,
    cityOfOrigin: lga,
    cityOfResidence: lga,
  };
}

function extractNameFieldsFromRecord(record) {
  const accountNameFromCsv = normalizeString(
    pickField(record, ['AccountName', 'accountName', 'ACCOUNT_NAME'])
  );
  const nameFromCsv = normalizeString(pickField(record, ['Name', 'fullName']));
  const fullName = nameFromCsv || accountNameFromCsv || 'Unknown';
  const accountName = accountNameFromCsv || fullName;
  const nameParts = fullName.split(/\s+/).filter(Boolean);
  const surname = nameParts[0] || 'Unknown';
  const firstName = nameParts[1] || 'Unknown';
  return { fullName, accountName, surname, firstName, nameFromCsv, accountNameFromCsv };
}

function recordHasNameInCsv(record) {
  const { nameFromCsv, accountNameFromCsv } = extractNameFieldsFromRecord(record);
  return Boolean(nameFromCsv || accountNameFromCsv);
}

function csvRowToBeneficiaryCreate(record, bankName, accountNo, now) {
  const { fullName, accountName, surname, firstName } = extractNameFieldsFromRecord(record);
  const loc = extractStateFieldsFromRecord(record);
  const bankCode = getRemitaCodeForBankName(bankName);

  return {
    fullName,
    accountName,
    surname,
    firstName,
    bankName,
    accountNo,
    ...(bankCode ? { bankCode } : {}),
    stateOfOrigin: loc.stateOfOrigin,
    stateOfResidence: loc.stateOfResidence,
    cityOfOrigin: loc.cityOfOrigin,
    cityOfResidence: loc.cityOfResidence,
    wardOfOrigin: normalizeString(pickField(record, ['Ward'])),
    communityOfOrigin: normalizeString(pickField(record, ['Community', 'COMMUNITY'])),
    dob: '1980-01-01',
    telephoneNo:
      normalizeString(
        pickField(record, ['TelephoneNo', 'PhoneNumber'])
      ) || '08000000000',
    legacyId: normalizeString(
      pickField(record, ['LegacyId', 'legacyId', 'LEGACY_ID'])
    ),
    ninBvn: normalizeString(pickField(record, ['NINBVN', 'NIN_BVN', 'ninBvn'])),
    hAddress: normalizeString(
      pickField(record, ['HAddress', 'ADDRESS', 'HomeAddress', 'hAddress'])
    ),
    householdSize: normalizeString(pickField(record, ['householdSize', 'HOUSEHOLD_SIZE'])),
    age: normalizeAgeForDb(pickField(record, ['Age', 'age', 'AGE'])),
    gender: normalizeString(pickField(record, ['Gender', 'gender', 'GENDER'])),
    nin: normalizeString(pickField(record, ['nid', 'NIN', 'nin'])),
    bvn: normalizeString(pickField(record, ['BVN', 'bvn'])),
    ward_class: normalizeString(
      pickField(record, ['Ward_Class', 'WARD_CLASS', 'ward_class'])
    ),
    nidhh: normalizeString(pickField(record, ['nidhh', 'NIDHH'])),
    createdAt: now,
    updatedAt: now,
  };
}

async function retryDb(label, fn, retries = 3, baseDelayMs = 2000) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (e) {
      console.error(`[${label}] Attempt ${attempt} failed: ${e.message}`);
      if (attempt >= retries) throw e;
      await new Promise((r) => setTimeout(r, baseDelayMs * attempt));
    }
  }
}

function buildCaseUpdate(rows, reliefId) {
  const ids = rows.map((r) => r.realBeneficiaryId);
  const idList = ids.join(',');

  const whenPaid = rows.map((r) => `WHEN ${r.realBeneficiaryId} THEN ${r.paidCycle}`).join(' ');
  const whenAmt = rows
    .map((r) => `WHEN ${r.realBeneficiaryId} THEN ${r.total_amount_paid}`)
    .join(' ');

  const sql = `
    UPDATE real_intervention_beneficiaries
    SET
      paidCycle = CASE realBeneficiaryId ${whenPaid} END,
      total_amount_paid = CASE realBeneficiaryId ${whenAmt} END,
      updatedAt = NOW()
    WHERE reliefId = :reliefId
      AND realBeneficiaryId IN (${idList})
  `;
  return sql;
}

/** Escape single-quoted SQL string literals (integer ids are interpolated only from our own data). */
function escapeSqlStr(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/'/g, "''");
}

function buildBankCodeUpdate(rows) {
  const byId = new Map();
  for (const row of rows) {
    const code = getRemitaCodeForBankName(row.bankName);
    if (code) byId.set(row.realBeneficiaryId, code);
  }
  if (!byId.size) return null;
  const when = [...byId.entries()]
    .map(([id, code]) => `WHEN ${id} THEN '${escapeSqlStr(code)}'`)
    .join(' ');
  const idList = [...byId.keys()].join(',');
  return `UPDATE real_beneficiaries SET bankCode = CASE id ${when} END, updatedAt = NOW() WHERE id IN (${idList})`;
}

/** Align real_beneficiaries state/city with CSV so stateOfResidence filters match the file. */
function buildBeneficiaryLocationUpdate(rows) {
  const uniq = [];
  const seen = new Set();
  for (const r of rows) {
    if (!r.stateOfResidence || seen.has(r.id)) continue;
    seen.add(r.id);
    uniq.push(r);
  }
  if (!uniq.length) return null;

  const whenRes = uniq.map((r) => `WHEN ${r.id} THEN '${escapeSqlStr(r.stateOfResidence)}'`).join(' ');
  const whenOrig = uniq.map((r) => `WHEN ${r.id} THEN '${escapeSqlStr(r.stateOfOrigin || r.stateOfResidence)}'`).join(
    ' '
  );
  let extra = '';
  const withLga = uniq.filter((r) => r.cityOfResidence);
  if (withLga.length) {
    const wCr = withLga.map((r) => `WHEN ${r.id} THEN '${escapeSqlStr(r.cityOfResidence)}'`).join(' ');
    const wCo = withLga.map((r) => `WHEN ${r.id} THEN '${escapeSqlStr(r.cityOfOrigin || r.cityOfResidence)}'`).join(
      ' '
    );
    extra = `, cityOfResidence = CASE id ${wCr} ELSE cityOfResidence END, cityOfOrigin = CASE id ${wCo} ELSE cityOfOrigin END`;
  }
  const idList = uniq.map((r) => r.id).join(',');
  return `UPDATE real_beneficiaries SET stateOfResidence = CASE id ${whenRes} END, stateOfOrigin = CASE id ${whenOrig} END${extra}, updatedAt = NOW() WHERE id IN (${idList})`;
}

function buildBeneficiaryNameUpdate(rows) {
  const uniq = [];
  const seen = new Set();
  for (const r of rows) {
    if (!r.fullName || seen.has(r.id)) continue;
    seen.add(r.id);
    uniq.push(r);
  }
  if (!uniq.length) return null;

  const whenFull = uniq.map((r) => `WHEN ${r.id} THEN '${escapeSqlStr(r.fullName)}'`).join(' ');
  const whenAcct = uniq.map((r) => `WHEN ${r.id} THEN '${escapeSqlStr(r.accountName)}'`).join(' ');
  const whenSur = uniq.map((r) => `WHEN ${r.id} THEN '${escapeSqlStr(r.surname)}'`).join(' ');
  const whenFirst = uniq.map((r) => `WHEN ${r.id} THEN '${escapeSqlStr(r.firstName)}'`).join(' ');
  const idList = uniq.map((r) => r.id).join(',');
  return `UPDATE real_beneficiaries SET fullName = CASE id ${whenFull} END, accountName = CASE id ${whenAcct} END, surname = CASE id ${whenSur} END, firstName = CASE id ${whenFirst} END, updatedAt = NOW() WHERE id IN (${idList})`;
}

async function main() {
  const reliefIdArg = process.argv.find((a) => /^--reliefId=/.test(a));
  const reliefId = reliefIdArg ? Number(String(reliefIdArg).split('=')[1]) : 37;
  const flushSizeArg = process.argv.find((a) => /^--flushSize=/.test(a));
  const pendingFlushSize = flushSizeArg
    ? Number(String(flushSizeArg).split('=')[1])
    : PENDING_FLUSH_SIZE;
  const sqlChunkArg = process.argv.find((a) => /^--sqlChunk=/.test(a));
  const sqlUpdateChunk = sqlChunkArg ? Number(String(sqlChunkArg).split('=')[1]) : SQL_UPDATE_CHUNK;

  const fileArg = process.argv.find((a) => a.toLowerCase().endsWith('.csv'));
  const file = fileArg ? path.resolve(process.cwd(), fileArg) : null;

  if (!file || !fs.existsSync(file)) {
    console.error('CSV file not found. Example: node scripts/update_paid_cycle_from_csv.js approved_for_payment.csv --reliefId=37');
    process.exit(1);
  }
  if (!Number.isFinite(reliefId) || reliefId <= 0) {
    console.error('Invalid --reliefId');
    process.exit(1);
  }
  if (!Number.isFinite(pendingFlushSize) || pendingFlushSize < 500 || pendingFlushSize > 20000) {
    console.error('Invalid --flushSize (use 500–20000, default 5000)');
    process.exit(1);
  }
  if (!Number.isFinite(sqlUpdateChunk) || sqlUpdateChunk < 100 || sqlUpdateChunk > 5000) {
    console.error('Invalid --sqlChunk (use 100–5000, default 1000)');
    process.exit(1);
  }

  association();
  sequelize.options.logging = false;
  await sequelize.authenticate();

  console.log(`[${new Date().toISOString()}] UPDATE paidCycle from CSV`);
  console.log(`File: ${file}`);
  const totalRowsExpected = await countExpectedRows(file, 'text/csv');

  console.log(`reliefId=${reliefId} | pendingFlushSize=${pendingFlushSize} | sqlUpdateChunk=${sqlUpdateChunk}`);
  console.log(`[SYSTEM] Expected data rows in file (approx): ${totalRowsExpected.toLocaleString()}`);
  console.log(
    '[SYSTEM] Parser: quoted CSV (RFC-style). Match: bankName+accountNo. Map: EligibleFor* -> paidCycle 0/1/2.'
  );

  console.log(
    `[SYSTEM] Flush to DB every ${pendingFlushSize.toLocaleString()} eligible rows. ` +
      `SQL CASE updates run in chunks of ${sqlUpdateChunk}. Throughput depends on DB + network.`
  );

  const parser = fs.createReadStream(file).pipe(
    parse({
      columns: true,
      skip_empty_lines: true,
      relax_column_count: true,
      quote: '"',
      escape: '"',
      relax_quotes: true,
      trim: true,
    })
  );

  let totalRead = 0;
  let totalSkippedNoBankOrAccount = 0;
  let totalSkippedUnknownTranche = 0;
  let totalCreatedBeneficiaries = 0;
  let totalInsertedInterventionLinks = 0;
  let totalStillUnresolvable = 0;
  let totalUpdatedRows = 0;
  let totalUpdatedBeneficiaryLocation = 0;
  let totalUpdatedBeneficiaryName = 0;
  let totalUpdatedBankCode = 0;
  let totalBatches = 0;
  /** After dedupe within each flush: how many distinct bank|account rows applied (sum of batch uniqueRows). */
  let cumulativeUniqueProcessed = 0;
  /** CSV rows that passed bank+account+tranche and were queued (includes duplicates before dedupe). */
  let totalEligibleQueued = 0;

  /** @type {{ bankName: string, accountNo: string, paidCycle: number, total_amount_paid: number, record: object }[]} */
  let pending = [];

  const flush = async () => {
    if (pending.length === 0) return;

    const rawChunk = pending.splice(0, pending.length);
    const byKey = new Map();
    for (const row of rawChunk) {
      byKey.set(makeKey(row.bankName, row.accountNo), row);
    }
    const chunk = Array.from(byKey.values());
    totalBatches++;
    cumulativeUniqueProcessed += chunk.length;

    const accountNos = [...new Set(chunk.map((c) => c.accountNo))];
    const bankNames = [...new Set(chunk.map((c) => c.bankName))];

    const [benefRows] = await retryDb('Select beneficiaries', () =>
      sequelize.query(
        `
        SELECT id, bankName, accountNo
        FROM real_beneficiaries
        WHERE accountNo IN (:accountNos)
          AND bankName IN (:bankNames)
        `,
        { replacements: { accountNos, bankNames } }
      )
    );

    const keyToBenefId = new Map();
    for (const r of benefRows || []) {
      keyToBenefId.set(makeKey(r.bankName, String(r.accountNo)), r.id);
    }

    const missingRows = chunk.filter(
      (row) => !keyToBenefId.has(makeKey(row.bankName, row.accountNo))
    );
    let createdThisBatch = 0;

    if (missingRows.length > 0) {
      const nowIns = new Date();
      const seenCreate = new Set();
      const toCreate = [];
      for (const row of missingRows) {
        const k = makeKey(row.bankName, row.accountNo);
        if (seenCreate.has(k)) continue;
        seenCreate.add(k);
        toCreate.push(csvRowToBeneficiaryCreate(row.record, row.bankName, row.accountNo, nowIns));
      }
      if (toCreate.length > 0) {
        await retryDb('Insert missing beneficiaries', () =>
          RealBeneficiary.bulkCreate(toCreate, { ignoreDuplicates: true })
        );
        createdThisBatch = toCreate.length;
        totalCreatedBeneficiaries += createdThisBatch;
      }

      const missAccts = [...new Set(missingRows.map((m) => m.accountNo))];
      const missBanks = [...new Set(missingRows.map((m) => m.bankName))];
      const [newRows] = await retryDb('Select beneficiaries after create', () =>
        sequelize.query(
          `
          SELECT id, bankName, accountNo
          FROM real_beneficiaries
          WHERE accountNo IN (:accountNos)
            AND bankName IN (:bankNames)
          `,
          { replacements: { accountNos: missAccts, bankNames: missBanks } }
        )
      );
      for (const r of newRows || []) {
        keyToBenefId.set(makeKey(r.bankName, String(r.accountNo)), r.id);
      }
    }

    const resolved = [];
    for (const row of chunk) {
      const id = keyToBenefId.get(makeKey(row.bankName, row.accountNo));
      if (!id) {
        totalStillUnresolvable++;
        continue;
      }
      resolved.push({ ...row, realBeneficiaryId: id });
    }

    if (resolved.length === 0) {
      const elapsed = (performance.now() - start) / 1000;
      const rps = cumulativeUniqueProcessed / Math.max(0.001, elapsed);
      console.log(
        `Batch #${totalBatches} | uniqueRows=${chunk.length} | cumulativeUnique=${cumulativeUniqueProcessed.toLocaleString()} | eligibleQueued=${totalEligibleQueued.toLocaleString()} | csvLines=${totalRead.toLocaleString()} | ~${rps.toFixed(0)} uniq/s | createdBenef=${createdThisBatch} | resolved=0`
      );
      return;
    }

    const uniqIds = [...new Set(resolved.map((b) => b.realBeneficiaryId))];
    const [intvRows] = await retryDb('Select interventions', () =>
      sequelize.query(
        `
        SELECT realBeneficiaryId
        FROM real_intervention_beneficiaries
        WHERE reliefId = :reliefId
          AND realBeneficiaryId IN (:ids)
        `,
        { replacements: { reliefId, ids: uniqIds } }
      )
    );

    const hasIntervention = new Set((intvRows || []).map((x) => x.realBeneficiaryId));

    const byBenefIdUpdate = new Map();
    const linkRows = [];
    const nowLink = new Date();

    for (const row of resolved) {
      if (hasIntervention.has(row.realBeneficiaryId)) {
        byBenefIdUpdate.set(row.realBeneficiaryId, {
          paidCycle: row.paidCycle,
          total_amount_paid: row.total_amount_paid,
        });
      } else {
        linkRows.push({
          reliefId,
          realBeneficiaryId: row.realBeneficiaryId,
          paidCycle: row.paidCycle,
          total_amount_paid: row.total_amount_paid,
          createdAt: nowLink,
          updatedAt: nowLink,
        });
      }
    }

    const toUpdate = Array.from(byBenefIdUpdate.entries()).map(([realBeneficiaryId, v]) => ({
      realBeneficiaryId,
      paidCycle: v.paidCycle,
      total_amount_paid: v.total_amount_paid,
    }));

    for (let i = 0; i < toUpdate.length; i += sqlUpdateChunk) {
      const slice = toUpdate.slice(i, i + sqlUpdateChunk);
      const sql = buildCaseUpdate(slice, reliefId);
      const [, meta] = await retryDb('Update paidCycle', () =>
        sequelize.query(sql, { replacements: { reliefId } })
      );
      const affected = Number(meta?.affectedRows ?? meta?.rowCount ?? 0);
      totalUpdatedRows += affected;
    }

    const bankCodeSql = buildBankCodeUpdate(resolved);
    if (bankCodeSql) {
      const [, metaBank] = await retryDb('Update beneficiary bankCode', () => sequelize.query(bankCodeSql));
      totalUpdatedBankCode += Number(metaBank?.affectedRows ?? metaBank?.rowCount ?? 0);
    }

    const locUpdates = resolved
      .map((r) => {
        const loc = extractStateFieldsFromRecord(r.record);
        return {
          id: r.realBeneficiaryId,
          stateOfResidence: loc.stateOfResidence,
          stateOfOrigin: loc.stateOfOrigin,
          cityOfResidence: loc.cityOfResidence,
          cityOfOrigin: loc.cityOfOrigin,
        };
      })
      .filter((r) => r.stateOfResidence);
    for (let i = 0; i < locUpdates.length; i += sqlUpdateChunk) {
      const slice = locUpdates.slice(i, i + sqlUpdateChunk);
      const sqlLoc = buildBeneficiaryLocationUpdate(slice);
      if (!sqlLoc) continue;
      const [, metaLoc] = await retryDb('Update beneficiary state from CSV', () => sequelize.query(sqlLoc));
      totalUpdatedBeneficiaryLocation += Number(metaLoc?.affectedRows ?? metaLoc?.rowCount ?? 0);
    }

    const nameUpdates = resolved
      .filter((r) => recordHasNameInCsv(r.record))
      .map((r) => {
        const names = extractNameFieldsFromRecord(r.record);
        return {
          id: r.realBeneficiaryId,
          fullName: names.fullName,
          accountName: names.accountName,
          surname: names.surname,
          firstName: names.firstName,
        };
      });

    for (let i = 0; i < nameUpdates.length; i += sqlUpdateChunk) {
      const slice = nameUpdates.slice(i, i + sqlUpdateChunk);
      const sqlName = buildBeneficiaryNameUpdate(slice);
      if (!sqlName) continue;
      const [, metaName] = await retryDb('Update beneficiary name from CSV', () => sequelize.query(sqlName));
      totalUpdatedBeneficiaryName += Number(metaName?.affectedRows ?? metaName?.rowCount ?? 0);
    }

    if (linkRows.length > 0) {
      const ins = await retryDb('Insert intervention links', () =>
        RealInterventionBeneficiary.bulkCreate(linkRows, { ignoreDuplicates: true })
      );
      const n = Array.isArray(ins) ? ins.length : linkRows.length;
      totalInsertedInterventionLinks += n;
    }

    const elapsed = (performance.now() - start) / 1000;
    const rps = cumulativeUniqueProcessed / Math.max(0.001, elapsed);
    console.log(
      `Batch #${totalBatches} | uniqueRows=${chunk.length} | cumulativeUnique=${cumulativeUniqueProcessed.toLocaleString()} | eligibleQueued=${totalEligibleQueued.toLocaleString()} | csvLines=${totalRead.toLocaleString()} | ~${rps.toFixed(0)} uniq/s | createdBenef=${createdThisBatch} | updateTargets=${toUpdate.length} | newLinks=${linkRows.length} | unresolved=${chunk.length - resolved.length}`
    );
  };

  const start = performance.now();

  for await (const record of parser) {
    totalRead++;
    if (totalRead % 100000 === 0) console.log(`Reading row ${totalRead.toLocaleString()}...`);

    const bankName = normalizeBankName(
      pickField(record, ['BankName', 'BANK', 'bankName', 'bank_name'])
    );
    const accountNo = normalizeAccountNo(
      pickField(record, ['AccountNumber', 'ACCOUNT', 'accountNo', 'account_no', 'acct', 'acctno'])
    );

    if (!bankName || !accountNo) {
      totalSkippedNoBankOrAccount++;
      continue;
    }

    const trancheRaw = pickField(record, ['TrancheStatus', 'trancheStatus', 'TRANCHE_STATUS']);
    let paidCycle = trancheStatusToPaidCycle(trancheRaw);
    if (paidCycle === null) {
      const payRaw = pickField(record, ['PaymentStatus', 'paymentStatus', 'PAYMENT_STATUS']);
      paidCycle = paymentStatusToPaidCycle(payRaw);
    }
    if (paidCycle === null) {
      totalSkippedUnknownTranche++;
      continue;
    }

    totalEligibleQueued++;

    pending.push({
      bankName,
      accountNo,
      paidCycle,
      total_amount_paid: totalAmountForPaidCycle(paidCycle),
      record,
    });

    if (pending.length >= pendingFlushSize) {
      await flush();
    }
    if (totalRead % 100000 === 0 && totalRowsExpected > 0) {
      const pct = Math.min(99, Math.floor((totalRead / totalRowsExpected) * 100));
      console.log(
        `Reading row ${totalRead.toLocaleString()} / ${totalRowsExpected.toLocaleString()} (~${pct}%) | applied ${cumulativeUniqueProcessed.toLocaleString()}`
      );
    }
  }

  await flush();

  const secs = (performance.now() - start) / 1000;
  console.log('\n========== SUMMARY ==========');
  console.log(`Expected rows (pre-count):     ${totalRowsExpected.toLocaleString()}`);
  console.log(`Total CSV lines parsed:        ${totalRead.toLocaleString()}`);
  console.log(`Eligible rows queued:        ${totalEligibleQueued.toLocaleString()} (same bank|acct can repeat before dedupe)`);
  console.log(`Distinct bank|acct processed:  ${cumulativeUniqueProcessed.toLocaleString()} (after in-batch dedupe)`);
  console.log(`Skipped (no bank/account):    ${totalSkippedNoBankOrAccount.toLocaleString()}`);
  console.log(`Skipped (unknown TrancheStatus): ${totalSkippedUnknownTranche.toLocaleString()}`);
  console.log(`New real_beneficiaries inserted (attempted unique keys): ${totalCreatedBeneficiaries.toLocaleString()}`);
  console.log(`New real_intervention_beneficiaries rows (bulkCreate length): ${totalInsertedInterventionLinks.toLocaleString()}`);
  console.log(`Still unresolvable after insert (investigate): ${totalStillUnresolvable.toLocaleString()}`);
  console.log(`DB rows updated (affectedRows): ${totalUpdatedRows.toLocaleString()}`);
  console.log(`real_beneficiaries location rows updated: ${totalUpdatedBeneficiaryLocation.toLocaleString()}`);
  console.log(`real_beneficiaries name rows updated: ${totalUpdatedBeneficiaryName.toLocaleString()}`);
  console.log(`real_beneficiaries bankCode rows updated: ${totalUpdatedBankCode.toLocaleString()}`);
  console.log(`Flush batches: ${totalBatches.toLocaleString()}`);
  console.log(`Elapsed: ${secs.toFixed(1)}s | avg ~${(cumulativeUniqueProcessed / Math.max(0.001, secs)).toFixed(0)} distinct bank|acct/s`);
  console.log('============================');

  await sequelize.close();
}

main().catch((err) => {
  console.error('FATAL:', err);
  process.exit(1);
});
