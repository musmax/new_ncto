/**
 * Align `real_beneficiaries` + `real_intervention_beneficiaries` with approved_for_payment.csv
 * using **account number + nidhh** (composite key; disambiguates shared account digits).
 *
 * For each CSV row with account, nidhh, and known tranche:
 *   - Find DB row(s) with same normalized `accountNo` **and** same normalized `nidhh`.
 *   - If CSV `State` ≠ `stateOfResidence` → update state fields from CSV.
 *   - If `paidCycle` on RIB differs → update `paidCycle` + `total_amount_paid` (or insert RIB).
 *   - Set **`isDueForPaymentCheck = true`** on every matched `real_beneficiaries` row (audit flag:
 *     “this person was resolved from the approved file with account+nidhh”).
 *
 * TrancheStatus → paidCycle:
 *   EligibleForFirstTranche → 0, EligibleForSecondTranche → 1, EligibleForThirdTranche → 2
 * Legacy: FirstSecondThird → 3, FirstSecond → 2
 *
 * Within each flush batch, duplicate composite keys (account|nidhh) keep **last** CSV row.
 *
 * Optional: `--accountOnly` restores legacy match on account only (no nidhh, no check flag).
 *
 * Usage:
 *   node scripts/repair_beneficiary_csv_account_match.js approved_for_payment.csv --reliefId=37
 *   node scripts/repair_beneficiary_csv_account_match.js file.csv --reliefId=37 --dryRun
 *   node scripts/repair_beneficiary_csv_account_match.js file.csv --reliefId=37 --accountOnly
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
const { RealInterventionBeneficiary } = require('../src/models/realnctoInterventionBeneficiary.model');

const AMOUNT_PER_TRANCHE = 25000;

function normalizeString(value) {
  const s = value == null ? '' : String(value).trim();
  return s.length ? s : null;
}

function normalizeAccountNo(value) {
  const raw = normalizeString(value);
  const digits = raw ? raw.replace(/[^\d]/g, '') : null;
  return digits && digits.length ? digits : null;
}

/** Same digit-stripping as account (nidhh in file is numeric). */
function normalizeNidhh(value) {
  return normalizeAccountNo(value);
}

function compositeKey(accountNo, nidhh) {
  return `${accountNo}|${nidhh || ''}`;
}

/** Compare CSV State vs DB stateOfResidence case-insensitively, trim, collapse inner spaces. */
function normalizeStateCompare(value) {
  const s = normalizeString(value);
  if (!s) return '';
  return s.replace(/\s+/g, ' ').toUpperCase();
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

function escapeSqlStr(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/'/g, "''");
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

function buildCaseRibUpdate(rows, reliefId) {
  const ids = rows.map((r) => r.realBeneficiaryId);
  const idList = ids.join(',');
  const whenPaid = rows.map((r) => `WHEN ${r.realBeneficiaryId} THEN ${r.paidCycle}`).join(' ');
  const whenAmt = rows.map((r) => `WHEN ${r.realBeneficiaryId} THEN ${r.total_amount_paid}`).join(' ');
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

async function main() {
  const reliefIdArg = process.argv.find((a) => /^--reliefId=/.test(a));
  const reliefId = reliefIdArg ? Number(String(reliefIdArg).split('=')[1]) : 37;
  const batchSizeArg = process.argv.find((a) => /^--batchSize=/.test(a));
  const batchSize = batchSizeArg ? Number(String(batchSizeArg).split('=')[1]) : 500;
  const dryRun = process.argv.includes('--dryRun') || process.argv.includes('--dry-run');
  const accountOnly = process.argv.includes('--accountOnly');

  const fileArg = process.argv.find((a) => a.toLowerCase().endsWith('.csv'));
  const file = fileArg ? path.resolve(process.cwd(), fileArg) : null;

  if (!file || !fs.existsSync(file)) {
    console.error(
      'Usage: node scripts/repair_beneficiary_csv_account_match.js approved_for_payment.csv --reliefId=37 [--dryRun]'
    );
    process.exit(1);
  }
  if (!Number.isFinite(reliefId) || reliefId <= 0) {
    console.error('Invalid --reliefId');
    process.exit(1);
  }

  association();
  sequelize.options.logging = false;
  await sequelize.authenticate();

  console.log(`[${new Date().toISOString()}] repair_beneficiary_csv_account_match`);
  console.log(`File: ${file}`);
  console.log(
    `reliefId=${reliefId} | matchKey=${accountOnly ? 'accountNo only (legacy)' : 'accountNo+nidhh'} | ` +
      `set isDueForPaymentCheck=${accountOnly ? 'no' : 'yes on match'} | batchSize=${batchSize} | dryRun=${dryRun}`
  );
  console.log(
    'You will see: (1) a line every 10k CSV rows while reading; (2) a line each flush; ' +
      `(first flush after ${(batchSize * 10).toLocaleString()} eligible rows in buffer).`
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
  let totalEligibleQueued = 0;
  let totalSkippedNoAccount = 0;
  let totalSkippedUnknownTranche = 0;
  let totalNoBeneficiary = 0;
  let totalSkippedNoNidhh = 0;
  let totalNidhhMismatch = 0;
  let totalDuplicateCompositeSameChunk = 0;
  let totalCompositeCsvRowsMatched = 0;
  let checkFlagRowsUpdated = 0;
  let totalOkAligned = 0;
  let totalStateFixed = 0;
  let totalCycleFixed = 0;
  let totalBothFixed = 0;
  let totalMissingInterventionInserted = 0;
  let ribRowsUpdated = 0;
  let benefRowsUpdated = 0;

  const sampleMismatches = [];
  const MAX_SAMPLES = 15;
  let flushBatchNum = 0;

  /** @type {{ accountNo: string, nidhh: string|null, paidCycle: number, total_amount_paid: number, record: object }[]} */
  let pending = [];

  const flush = async () => {
    if (pending.length === 0) return;

    flushBatchNum++;
    const rawChunk = pending.splice(0, pending.length);
    console.log(
      `[flush #${flushBatchNum}] DB pass: ${rawChunk.length.toLocaleString()} eligible CSV rows in buffer (deduping in batch...)`
    );
    const byKey = new Map();
    for (const row of rawChunk) {
      const k = accountOnly ? row.accountNo : compositeKey(row.accountNo, row.nidhh);
      byKey.set(k, row);
    }
    if (rawChunk.length > byKey.size) {
      totalDuplicateCompositeSameChunk += rawChunk.length - byKey.size;
    }
    const chunk = Array.from(byKey.values());
    const accountNos = [...new Set(chunk.map((c) => c.accountNo))];

    const [benefRows] = await retryDb('Select by accountNo', () =>
      sequelize.query(
        `
        SELECT id, accountNo, bankName, nidhh, stateOfResidence, stateOfOrigin, cityOfResidence, cityOfOrigin
        FROM real_beneficiaries
        WHERE accountNo IN (:accountNos)
        `,
        { replacements: { accountNos } }
      )
    );

    const byAccountDb = new Map();
    for (const r of benefRows || []) {
      const acct = String(r.accountNo || '').replace(/[^\d]/g, '');
      if (!byAccountDb.has(acct)) byAccountDb.set(acct, []);
      byAccountDb.get(acct).push(r);
    }

    const allIds = [];
    for (const r of benefRows || []) allIds.push(r.id);

    const ribByBenefId = new Map();
    if (allIds.length) {
      const [ribRows] = await retryDb('Select interventions', () =>
        sequelize.query(
          `
          SELECT realBeneficiaryId, paidCycle, total_amount_paid, deletedAt
          FROM real_intervention_beneficiaries
          WHERE reliefId = :reliefId
            AND realBeneficiaryId IN (:ids)
          `,
          { replacements: { reliefId, ids: allIds } }
        )
      );
      for (const x of ribRows || []) {
        if (x.deletedAt != null) continue;
        ribByBenefId.set(Number(x.realBeneficiaryId), x);
      }
    }

    const toUpdateBenef = [];
    const toUpdateRib = [];
    const toInsertRib = [];
    const nowLink = new Date();
    const matchedCheckIds = new Set();

    for (const csvRow of chunk) {
      const loc = extractStateFieldsFromRecord(csvRow.record);
      const csvStateNorm = normalizeStateCompare(loc.stateOfResidence);
      const benefList = byAccountDb.get(csvRow.accountNo);

      if (!benefList || benefList.length === 0) {
        totalNoBeneficiary++;
        continue;
      }

      let toProcess = benefList;
      if (!accountOnly) {
        const n = csvRow.nidhh;
        toProcess = benefList.filter((b) => normalizeNidhh(b.nidhh) === n);
        if (toProcess.length === 0) {
          totalNidhhMismatch++;
          continue;
        }
      }

      totalCompositeCsvRowsMatched++;

      for (const ben of toProcess) {
        if (!accountOnly) {
          matchedCheckIds.add(Number(ben.id));
        }

        const dbStateNorm = normalizeStateCompare(ben.stateOfResidence);
        const stateMismatch = csvStateNorm !== dbStateNorm;

        const rib = ribByBenefId.get(Number(ben.id));
        const dbCycle = rib == null || rib.paidCycle == null ? null : Number(rib.paidCycle);
        const cycleMismatch = dbCycle !== csvRow.paidCycle;

        if (!stateMismatch && !cycleMismatch) {
          totalOkAligned++;
          continue;
        }

        if (sampleMismatches.length < MAX_SAMPLES) {
          sampleMismatches.push({
            accountNo: csvRow.accountNo,
            nidhh: csvRow.nidhh,
            benefId: ben.id,
            csvState: loc.stateOfResidence,
            dbState: ben.stateOfResidence,
            csvPaidCycle: csvRow.paidCycle,
            dbPaidCycle: dbCycle,
            hasRib: rib != null,
          });
        }

        let fixState = false;
        let fixCycle = false;
        if (stateMismatch) {
          fixState = true;
          toUpdateBenef.push({
            id: ben.id,
            stateOfResidence: loc.stateOfResidence,
            stateOfOrigin: loc.stateOfOrigin,
            cityOfResidence: loc.cityOfResidence,
            cityOfOrigin: loc.cityOfOrigin,
          });
        }
        if (cycleMismatch) {
          fixCycle = true;
          if (rib) {
            toUpdateRib.push({
              realBeneficiaryId: ben.id,
              paidCycle: csvRow.paidCycle,
              total_amount_paid: csvRow.total_amount_paid,
            });
          } else {
            toInsertRib.push({
              reliefId,
              realBeneficiaryId: ben.id,
              paidCycle: csvRow.paidCycle,
              total_amount_paid: csvRow.total_amount_paid,
              createdAt: nowLink,
              updatedAt: nowLink,
            });
          }
        }
        if (fixState && fixCycle) totalBothFixed++;
        else if (fixState) totalStateFixed++;
        else if (fixCycle) totalCycleFixed++;
      }
    }

    let benefThisFlush = 0;
    let ribThisFlush = 0;

    if (dryRun) {
      console.log(
        `[flush #${flushBatchNum}] dryRun — would update benef loc: ${toUpdateBenef.length.toLocaleString()} | rib: ${toUpdateRib.length.toLocaleString()} | insert rib: ${toInsertRib.length.toLocaleString()} | ` +
          `isDueForPaymentCheck beneficiaries: ${matchedCheckIds.size.toLocaleString()}`
      );
      return;
    }

    if (!accountOnly && matchedCheckIds.size > 0) {
      const ids = [...matchedCheckIds];
      for (let i = 0; i < ids.length; i += batchSize) {
        const slice = ids.slice(i, i + batchSize);
        const idList = slice.join(',');
        const [, meta] = await retryDb('Set isDueForPaymentCheck', () =>
          sequelize.query(
            `UPDATE real_beneficiaries SET isDueForPaymentCheck = 1, updatedAt = NOW() WHERE id IN (${idList})`
          )
        );
        checkFlagRowsUpdated += Number(meta?.affectedRows ?? meta?.rowCount ?? 0);
      }
    }

    for (let i = 0; i < toUpdateBenef.length; i += batchSize) {
      const slice = toUpdateBenef.slice(i, i + batchSize);
      const sql = buildBeneficiaryLocationUpdate(slice);
      if (!sql) continue;
      const [, meta] = await retryDb('Update real_beneficiaries', () => sequelize.query(sql));
      const n = Number(meta?.affectedRows ?? meta?.rowCount ?? 0);
      benefThisFlush += n;
      benefRowsUpdated += n;
    }

    for (let i = 0; i < toUpdateRib.length; i += batchSize) {
      const slice = toUpdateRib.slice(i, i + batchSize);
      const sql = buildCaseRibUpdate(slice, reliefId);
      const [, meta] = await retryDb('Update rib paidCycle', () =>
        sequelize.query(sql, { replacements: { reliefId } })
      );
      const n = Number(meta?.affectedRows ?? meta?.rowCount ?? 0);
      ribThisFlush += n;
      ribRowsUpdated += n;
    }

    let insThisFlush = 0;
    if (toInsertRib.length) {
      const ins = await retryDb('Insert missing rib', () =>
        RealInterventionBeneficiary.bulkCreate(toInsertRib, { ignoreDuplicates: true })
      );
      insThisFlush = Array.isArray(ins) ? ins.length : toInsertRib.length;
      totalMissingInterventionInserted += insThisFlush;
    }

    console.log(
      `[flush #${flushBatchNum}] done — distinct keys this batch: ${chunk.length.toLocaleString()} | ` +
        `DB rows updated: real_beneficiaries=${benefThisFlush.toLocaleString()} | rib=${ribThisFlush.toLocaleString()} | rib_inserted=${insThisFlush.toLocaleString()} | ` +
        `isDueForPaymentCheck touches=${accountOnly ? 0 : [...matchedCheckIds].length}`
    );
  };

  const start = performance.now();

  for await (const record of parser) {
    totalRead++;

    const accountNo = normalizeAccountNo(pickField(record, ['AccountNumber', 'ACCOUNT', 'accountNo', 'account_no', 'acct']));
    if (!accountNo) {
      totalSkippedNoAccount++;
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

    const nidhhRaw = pickField(record, ['nidhh', 'NIDHH', 'Nidhh']);
    const nidhh = accountOnly ? null : normalizeNidhh(nidhhRaw);
    if (!accountOnly && !nidhh) {
      totalSkippedNoNidhh++;
      continue;
    }

    pending.push({
      accountNo,
      nidhh,
      paidCycle,
      total_amount_paid: totalAmountForPaidCycle(paidCycle),
      record,
    });
    totalEligibleQueued++;

    if (totalRead % 10000 === 0) {
      console.log(
        `… still reading CSV — lines read: ${totalRead.toLocaleString()} | eligible rows: ${totalEligibleQueued.toLocaleString()} | pending: ${pending.length.toLocaleString()}`
      );
    }

    if (pending.length >= batchSize * 10) {
      await flush();
    }
  }

  await flush();

  const secs = (performance.now() - start) / 1000;

  if (dryRun) {
    console.log('\n(--dryRun: no database writes; counts below reflect what would be checked/fixed)');
  }

  console.log('\n========== SUMMARY ==========');
  console.log(`Total CSV lines read:           ${totalRead.toLocaleString()}`);
  console.log(`Eligible queued (account${accountOnly ? '' : '+nidhh'}+tranche): ${totalEligibleQueued.toLocaleString()}`);
  console.log(`Skipped (no account):           ${totalSkippedNoAccount.toLocaleString()}`);
  if (!accountOnly) {
    console.log(`Skipped (no nidhh in CSV):     ${totalSkippedNoNidhh.toLocaleString()}`);
    console.log(`CSV rows matched account+nidhh: ${totalCompositeCsvRowsMatched.toLocaleString()} (deduped per flush batch)`);
    console.log(`Account in DB but nidhh mismatch: ${totalNidhhMismatch.toLocaleString()}`);
  }
  console.log(`Skipped (unknown tranche):      ${totalSkippedUnknownTranche.toLocaleString()}`);
  console.log(`Duplicate key in batch (last wins): ${totalDuplicateCompositeSameChunk.toLocaleString()}`);
  console.log(`No beneficiary for accountNo:   ${totalNoBeneficiary.toLocaleString()}`);
  console.log(`Rows OK (state + cycle match):  ${totalOkAligned.toLocaleString()}`);
  console.log(`Fixes needed — state only:      ${totalStateFixed.toLocaleString()}`);
  console.log(`Fixes needed — paidCycle only:  ${totalCycleFixed.toLocaleString()}`);
  console.log(`Fixes needed — both:            ${totalBothFixed.toLocaleString()}`);
  if (!dryRun) {
    if (!accountOnly) {
      console.log(`isDueForPaymentCheck=1 (affected row updates): ${checkFlagRowsUpdated.toLocaleString()}`);
    }
    console.log(`real_beneficiaries rows updated (state/LGA CASE): ${benefRowsUpdated.toLocaleString()}`);
    console.log(`real_intervention_beneficiaries updated: ${ribRowsUpdated.toLocaleString()}`);
    console.log(`RIB rows inserted (was missing): ${totalMissingInterventionInserted.toLocaleString()}`);
  }
  console.log(`Elapsed: ${secs.toFixed(1)}s`);

  if (sampleMismatches.length) {
    console.log(`\nSample mismatches (max ${MAX_SAMPLES}):`);
    console.log(JSON.stringify(sampleMismatches, null, 2));
  }

  console.log('============================');

  await sequelize.close();
}

main().catch((err) => {
  console.error('FATAL:', err);
  process.exit(1);
});
