const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { parse } = require('csv-parse');
const ExcelJS = require('exceljs');
const { performance } = require('perf_hooks');

const { sequelize } = require('../config/database');
const { RealBeneficiary } = require('../models/real_beneficiary.model');
const { RealInterventionBeneficiary } = require('../models/realnctoInterventionBeneficiary.model');
const { getRemitaCodeForBankName } = require('../utils/remitaBankCodeResolver');
const {
  PENDING_FLUSH_SIZE,
  SQL_UPDATE_CHUNK,
} = require('../constants/tagUploadProcessing');

const AMOUNT_PER_TRANCHE = 25000;
const PROGRESS_REPORT_EVERY_N_ROWS = 10000;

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

function trancheStatusToPaidCycle(raw) {
  const v = String(raw == null ? '' : raw).trim();
  if (v === 'EligibleForFirstTranche') return 0;
  if (v === 'EligibleForSecondTranche') return 1;
  if (v === 'EligibleForThirdTranche') return 2;
  if (v === 'FirstSecondThird') return 3;
  if (v === 'FirstSecond') return 2;
  return null;
}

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
      normalizeString(pickField(record, ['TelephoneNo', 'PhoneNumber'])) || '08000000000',
    legacyId: normalizeString(pickField(record, ['LegacyId', 'legacyId', 'LEGACY_ID'])),
    ninBvn: normalizeString(pickField(record, ['NINBVN', 'NIN_BVN', 'ninBvn'])),
    hAddress: normalizeString(pickField(record, ['HAddress', 'ADDRESS', 'HomeAddress', 'hAddress'])),
    householdSize: normalizeString(pickField(record, ['householdSize', 'HOUSEHOLD_SIZE'])),
    age: normalizeAgeForDb(pickField(record, ['Age', 'age', 'AGE'])),
    gender: normalizeString(pickField(record, ['Gender', 'gender', 'GENDER'])),
    nin: normalizeString(pickField(record, ['nid', 'NIN', 'nin'])),
    bvn: normalizeString(pickField(record, ['BVN', 'bvn'])),
    ward_class: normalizeString(pickField(record, ['Ward_Class', 'WARD_CLASS', 'ward_class'])),
    nidhh: normalizeString(pickField(record, ['nidhh', 'NIDHH'])),
    createdAt: now,
    updatedAt: now,
  };
}

function escapeSqlStr(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/'/g, "''");
}

function buildCaseUpdate(rows, reliefId) {
  const ids = rows.map((r) => r.realBeneficiaryId);
  const idList = ids.join(',');
  const whenPaid = rows.map((r) => `WHEN ${r.realBeneficiaryId} THEN ${r.paidCycle}`).join(' ');
  const whenAmt = rows
    .map((r) => `WHEN ${r.realBeneficiaryId} THEN ${r.total_amount_paid}`)
    .join(' ');

  return `
    UPDATE real_intervention_beneficiaries
    SET
      paidCycle = CASE realBeneficiaryId ${whenPaid} END,
      total_amount_paid = CASE realBeneficiaryId ${whenAmt} END,
      updatedAt = NOW()
    WHERE reliefId = :reliefId
      AND realBeneficiaryId IN (${idList})
  `;
}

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
  const whenOrig = uniq
    .map((r) => `WHEN ${r.id} THEN '${escapeSqlStr(r.stateOfOrigin || r.stateOfResidence)}'`)
    .join(' ');
  let extra = '';
  const withLga = uniq.filter((r) => r.cityOfResidence);
  if (withLga.length) {
    const wCr = withLga.map((r) => `WHEN ${r.id} THEN '${escapeSqlStr(r.cityOfResidence)}'`).join(' ');
    const wCo = withLga
      .map((r) => `WHEN ${r.id} THEN '${escapeSqlStr(r.cityOfOrigin || r.cityOfResidence)}'`)
      .join(' ');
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

function buildTagUpdate(ids, tag) {
  const uniq = [...new Set(ids.filter(Boolean))];
  if (!uniq.length || !tag) return null;
  const idList = uniq.join(',');
  return `UPDATE real_beneficiaries SET tag = '${escapeSqlStr(tag)}', updatedAt = NOW() WHERE id IN (${idList})`;
}

/** Set bankCode from Remita static list when bankName matches. */
function buildBankCodeUpdate(rows) {
  const byId = new Map();
  for (const r of rows) {
    const code = getRemitaCodeForBankName(r.bankName);
    if (code) byId.set(r.realBeneficiaryId, code);
  }
  if (!byId.size) return null;
  const when = [...byId.entries()]
    .map(([id, code]) => `WHEN ${id} THEN '${escapeSqlStr(code)}'`)
    .join(' ');
  const idList = [...byId.keys()].join(',');
  return `UPDATE real_beneficiaries SET bankCode = CASE id ${when} END, updatedAt = NOW() WHERE id IN (${idList})`;
}

async function retryDb(label, fn, retries = 3, baseDelayMs = 2000) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if (attempt >= retries) throw e;
      await new Promise((r) => setTimeout(r, baseDelayMs * attempt));
    }
  }
}

function parseRecordToPending(record) {
  const bankName = normalizeBankName(
    pickField(record, ['BankName', 'BANK', 'bankName', 'bank_name'])
  );
  const accountNo = normalizeAccountNo(
    pickField(record, ['AccountNumber', 'ACCOUNT', 'accountNo', 'account_no', 'acct', 'acctno'])
  );

  if (!bankName || !accountNo) {
    return { skip: 'no_bank_or_account' };
  }

  const trancheRaw = pickField(record, ['TrancheStatus', 'trancheStatus', 'TRANCHE_STATUS']);
  let paidCycle = trancheStatusToPaidCycle(trancheRaw);
  if (paidCycle === null) {
    const payRaw = pickField(record, ['PaymentStatus', 'paymentStatus', 'PAYMENT_STATUS']);
    paidCycle = paymentStatusToPaidCycle(payRaw);
  }
  if (paidCycle === null) {
    return { skip: 'unknown_tranche' };
  }

  return {
    skip: null,
    row: {
      bankName,
      accountNo,
      paidCycle,
      total_amount_paid: totalAmountForPaidCycle(paidCycle),
      record,
    },
  };
}

async function* iterateCsvRecords(filePath) {
  const parser = fs.createReadStream(filePath).pipe(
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
  for await (const record of parser) {
    yield record;
  }
}

async function* iterateExcelRecords(filePath) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);
  const sheet = workbook.worksheets[0];
  if (!sheet) return;

  const headerRow = sheet.getRow(1);
  const headers = [];
  headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    const h = cell.value == null ? '' : String(cell.value).trim();
    headers[colNumber] = h || `col_${colNumber}`;
  });

  for (let r = 2; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    const record = {};
    let hasValue = false;
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const key = headers[colNumber];
      if (!key) return;
      const v = cell.value;
      if (v != null && String(v).trim() !== '') hasValue = true;
      record[key] = v == null ? '' : v instanceof Date ? v.toISOString() : String(v);
    });
    if (hasValue) yield record;
  }
}

function isCsvFile(filePath, fileType) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.csv') return true;
  if (fileType === 'text/csv') return true;
  return false;
}

/** Fast line count for CSV (minus header). */
async function countCsvDataRows(filePath) {
  let lines = 0;
  const rl = readline.createInterface({
    input: fs.createReadStream(filePath),
    crlfDelay: Infinity,
  });
  for await (const line of rl) {
    if (line.trim()) lines++;
  }
  return Math.max(0, lines - 1);
}

async function countExcelDataRows(filePath) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);
  const sheet = workbook.worksheets[0];
  if (!sheet || sheet.rowCount < 2) return 0;
  let count = 0;
  for (let r = 2; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    let hasValue = false;
    row.eachCell({ includeEmpty: false }, (cell) => {
      if (cell.value != null && String(cell.value).trim() !== '') hasValue = true;
    });
    if (hasValue) count++;
  }
  return count;
}

async function countExpectedRows(filePath, fileType) {
  if (isCsvFile(filePath, fileType)) return countCsvDataRows(filePath);
  return countExcelDataRows(filePath);
}

function buildProgressPayload(stats, phase) {
  const total = stats.totalRowsExpected || 0;
  const read = stats.totalRead;
  const applied = stats.cumulativeUniqueProcessed;

  let percentage = 0;
  if (phase === 'completed') {
    percentage = 100;
  } else if (total > 0) {
    percentage = Math.min(99, Math.floor((read / total) * 100));
  } else if (read > 0) {
    percentage = 1;
  }

  const fmt = (n) => Number(n).toLocaleString();
  let message;
  if (phase === 'counting') {
    message = 'Counting rows in file…';
  } else if (total > 0) {
    message = `Read ${fmt(read)} of ${fmt(total)} rows · ${fmt(applied)} applied to DB`;
    if (stats.totalBatches > 0) message += ` (batch ${stats.totalBatches})`;
  } else {
    message = `Read ${fmt(read)} rows · ${fmt(applied)} applied to DB`;
  }

  return {
    percentage,
    phase,
    message,
    totalRowsExpected: total,
    rowsRead: read,
    rowsApplied: applied,
    rowsSkippedNoBankOrAccount: stats.totalSkippedNoBankOrAccount,
    rowsSkippedUnknownTranche: stats.totalSkippedUnknownTranche,
    pendingFlushSize: stats.pendingFlushSize,
    sqlUpdateChunk: stats.sqlUpdateChunk,
    currentBatch: stats.totalBatches,
    ...stats,
  };
}

/**
 * Process approved-for-payment CSV/Excel (same logic as scripts/update_paid_cycle_from_csv.js).
 * Sets real_beneficiaries.tag on every matched/created beneficiary.
 */
async function processApprovedPaymentFile({
  filePath,
  fileType,
  reliefId,
  tag,
  pendingFlushSize = PENDING_FLUSH_SIZE,
  sqlUpdateChunk = SQL_UPDATE_CHUNK,
  onProgress,
}) {
  if (!filePath || !fs.existsSync(filePath)) {
    throw new Error(`File not found: ${filePath}`);
  }
  if (!reliefId || reliefId <= 0) {
    throw new Error('reliefId is required');
  }
  if (!tag || !String(tag).trim()) {
    throw new Error('tag is required');
  }

  const normalizedTag = String(tag).trim();
  const start = performance.now();

  const stats = {
    totalRowsExpected: 0,
    totalRead: 0,
    totalSkippedNoBankOrAccount: 0,
    totalSkippedUnknownTranche: 0,
    totalCreatedBeneficiaries: 0,
    totalInsertedInterventionLinks: 0,
    totalStillUnresolvable: 0,
    totalUpdatedRows: 0,
    totalUpdatedBeneficiaryLocation: 0,
    totalUpdatedBeneficiaryName: 0,
    totalTagUpdated: 0,
    totalBankCodeUpdated: 0,
    totalBatches: 0,
    cumulativeUniqueProcessed: 0,
    totalEligibleQueued: 0,
    pendingFlushSize,
    sqlUpdateChunk,
    reliefId,
    tag: normalizedTag,
  };

  let pending = [];

  const reportProgress = async (phase = 'processing') => {
    if (!onProgress) return;
    await onProgress(buildProgressPayload(stats, phase));
  };

  if (onProgress) {
    await reportProgress('counting');
  }
  stats.totalRowsExpected = await countExpectedRows(filePath, fileType);
  await reportProgress('processing');

  const flush = async () => {
    if (pending.length === 0) return;

    const rawChunk = pending.splice(0, pending.length);
    const byKey = new Map();
    for (const row of rawChunk) {
      byKey.set(makeKey(row.bankName, row.accountNo), row);
    }
    const chunk = Array.from(byKey.values());
    stats.totalBatches++;
    stats.cumulativeUniqueProcessed += chunk.length;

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

    const missingRows = chunk.filter((row) => !keyToBenefId.has(makeKey(row.bankName, row.accountNo)));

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
        stats.totalCreatedBeneficiaries += toCreate.length;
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
        stats.totalStillUnresolvable++;
        continue;
      }
      resolved.push({ ...row, realBeneficiaryId: id });
    }

    if (resolved.length === 0) {
      await reportProgress();
      return;
    }

    const tagSql = buildTagUpdate(
      resolved.map((r) => r.realBeneficiaryId),
      normalizedTag
    );
    if (tagSql) {
      const [, metaTag] = await retryDb('Update beneficiary tag', () => sequelize.query(tagSql));
      stats.totalTagUpdated += Number(metaTag?.affectedRows ?? metaTag?.rowCount ?? 0);
    }

    const bankCodeSql = buildBankCodeUpdate(resolved);
    if (bankCodeSql) {
      const [, metaBank] = await retryDb('Update beneficiary bankCode', () => sequelize.query(bankCodeSql));
      stats.totalBankCodeUpdated += Number(metaBank?.affectedRows ?? metaBank?.rowCount ?? 0);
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
      stats.totalUpdatedRows += Number(meta?.affectedRows ?? meta?.rowCount ?? 0);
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
      stats.totalUpdatedBeneficiaryLocation += Number(metaLoc?.affectedRows ?? metaLoc?.rowCount ?? 0);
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
      stats.totalUpdatedBeneficiaryName += Number(metaName?.affectedRows ?? metaName?.rowCount ?? 0);
    }

    if (linkRows.length > 0) {
      const ins = await retryDb('Insert intervention links', () =>
        RealInterventionBeneficiary.bulkCreate(linkRows, { ignoreDuplicates: true })
      );
      const n = Array.isArray(ins) ? ins.length : linkRows.length;
      stats.totalInsertedInterventionLinks += n;
    }

    await reportProgress();
  };

  const recordIterator = isCsvFile(filePath, fileType)
    ? iterateCsvRecords(filePath)
    : iterateExcelRecords(filePath);

  for await (const record of recordIterator) {
    stats.totalRead++;
    const parsed = parseRecordToPending(record);
    if (parsed.skip === 'no_bank_or_account') {
      stats.totalSkippedNoBankOrAccount++;
      continue;
    }
    if (parsed.skip === 'unknown_tranche') {
      stats.totalSkippedUnknownTranche++;
      continue;
    }

    stats.totalEligibleQueued++;
    pending.push(parsed.row);

    if (pending.length >= pendingFlushSize) {
      await flush();
    }

    if (stats.totalRead % PROGRESS_REPORT_EVERY_N_ROWS === 0) {
      await reportProgress('processing');
    }
  }

  await flush();

  const elapsedSeconds = (performance.now() - start) / 1000;
  const summary = {
    ...buildProgressPayload(stats, 'completed'),
    elapsedSeconds: Number(elapsedSeconds.toFixed(1)),
    throughputPerSecond: Number(
      (stats.cumulativeUniqueProcessed / Math.max(0.001, elapsedSeconds)).toFixed(0)
    ),
  };

  if (onProgress) {
    await onProgress(summary);
  }

  return summary;
}

module.exports = {
  processApprovedPaymentFile,
  parseRecordToPending,
  makeKey,
  countExpectedRows,
  PENDING_FLUSH_SIZE,
  SQL_UPDATE_CHUNK,
};