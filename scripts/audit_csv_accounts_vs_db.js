/**
 * Audit approved_for_payment.csv vs real_beneficiaries (account + nidhh).
 *
 * Reports:
 *   - total CSV lines read
 *   - rows with account + tranche + nidhh (eligible for repair)
 *   - distinct composite keys (accountDigits|nidhhDigits) — last row wins same as repair batch dedupe
 *   - how many of those keys exist in DB with matching account + nidhh
 *   - how many have isDueForPaymentCheck = 1
 *   - sample: CSV keys not found in DB, or found but check flag false
 *
 * Usage:
 *   node scripts/audit_csv_accounts_vs_db.js approved_for_payment.csv
 */

const path = require('path');

process.env.NODE_ENV = 'development';
process.env.DB_NAME = 'ncto';

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const fs = require('fs');
const { parse } = require('csv-parse');

const { sequelize } = require('../src/config/database');
const { association } = require('../src/models');

function normalizeString(value) {
  const s = value == null ? '' : String(value).trim();
  return s.length ? s : null;
}

function digitsOnly(value) {
  const raw = normalizeString(value);
  const d = raw ? raw.replace(/[^\d]/g, '') : '';
  return d.length ? d : null;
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

function compositeKey(accountDigits, nidhhDigits) {
  return `${accountDigits}|${nidhhDigits || ''}`;
}

async function main() {
  const fileArg = process.argv.find((a) => a.toLowerCase().endsWith('.csv'));
  const file = fileArg ? path.resolve(process.cwd(), fileArg) : null;
  if (!file || !fs.existsSync(file)) {
    console.error('Usage: node scripts/audit_csv_accounts_vs_db.js approved_for_payment.csv');
    process.exit(1);
  }

  association();
  sequelize.options.logging = false;
  await sequelize.authenticate();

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

  let totalLines = 0;
  let skippedNoAccount = 0;
  let skippedNoNidhh = 0;
  let skippedNoTranche = 0;

  /** last wins per composite key (same as repair flush dedupe) */
  const lastRowByKey = new Map();

  for await (const record of parser) {
    totalLines++;
    const account = digitsOnly(
      pickField(record, ['AccountNumber', 'ACCOUNT', 'accountNo', 'account_no', 'acct'])
    );
    if (!account) {
      skippedNoAccount++;
      continue;
    }
    const nidhh = digitsOnly(pickField(record, ['nidhh', 'NIDHH', 'Nidhh']));
    if (!nidhh) {
      skippedNoNidhh++;
      continue;
    }
    const trancheRaw = pickField(record, ['TrancheStatus', 'trancheStatus', 'TRANCHE_STATUS']);
    let pc = trancheStatusToPaidCycle(trancheRaw);
    if (pc === null) {
      const payRaw = pickField(record, ['PaymentStatus', 'paymentStatus', 'PAYMENT_STATUS']);
      pc = paymentStatusToPaidCycle(payRaw);
    }
    if (pc === null) {
      skippedNoTranche++;
      continue;
    }
    const k = compositeKey(account, nidhh);
    lastRowByKey.set(k, { account, nidhh, rowApprox: totalLines });
  }

  const distinctKeys = [...lastRowByKey.keys()];
  const nDistinct = distinctKeys.length;

  console.log('========== CSV side ==========');
  console.log(`Lines parsed (data rows after header): ${totalLines.toLocaleString()}`);
  console.log(`Skipped — no account:        ${skippedNoAccount.toLocaleString()}`);
  console.log(`Skipped — no nidhh:          ${skippedNoNidhh.toLocaleString()}`);
  console.log(`Skipped — unknown tranche:   ${skippedNoTranche.toLocaleString()}`);
  console.log(`Eligible rows (acct+nidhh+tranche): ${(totalLines - skippedNoAccount - skippedNoNidhh - skippedNoTranche).toLocaleString()}`);
  console.log(`Distinct keys (acct|nidhh, last wins): ${nDistinct.toLocaleString()}`);
  console.log(`Duplicate lines absorbed by last-wins: ${(totalLines - skippedNoAccount - skippedNoNidhh - skippedNoTranche - nDistinct).toLocaleString()}\n`);

  const CHUNK = 4000;
  let inDbMatch = 0;
  let checkTrue = 0;
  const notInDb = [];
  const inDbCheckFalse = [];

  for (let i = 0; i < distinctKeys.length; i += CHUNK) {
    const slice = distinctKeys.slice(i, i + CHUNK);
    const accounts = [...new Set(slice.map((k) => k.split('|')[0]))];

    const [rows] = await sequelize.query(
      `
      SELECT id, accountNo, nidhh, isDueForPaymentCheck
      FROM real_beneficiaries
      WHERE accountNo IN (:accounts)
      `,
      { replacements: { accounts } }
    );

    const byComposite = new Map();
    for (const r of rows || []) {
      const a = digitsOnly(r.accountNo);
      const n = digitsOnly(r.nidhh);
      if (!a || !n) continue;
      byComposite.set(compositeKey(a, n), r);
    }

    for (const k of slice) {
      const row = byComposite.get(k);
      if (!row) {
        if (notInDb.length < 30) notInDb.push({ key: k, ...lastRowByKey.get(k) });
        continue;
      }
      inDbMatch++;
      if (row.isDueForPaymentCheck === true || row.isDueForPaymentCheck === 1) checkTrue++;
      else if (inDbCheckFalse.length < 30) {
        inDbCheckFalse.push({
          key: k,
          id: row.id,
          isDueForPaymentCheck: row.isDueForPaymentCheck,
        });
      }
    }
  }

  console.log('========== DB side (real_beneficiaries) ==========');
  console.log(`Distinct CSV keys found in DB (acct+nidhh match): ${inDbMatch.toLocaleString()}`);
  console.log(`Of those, isDueForPaymentCheck = 1:              ${checkTrue.toLocaleString()}`);
  console.log(`Distinct CSV keys NOT in DB:                     ${(nDistinct - inDbMatch).toLocaleString()}\n`);

  if (notInDb.length) {
    console.log(`Sample not in DB (max ${notInDb.length}):`);
    console.log(JSON.stringify(notInDb, null, 2));
    console.log('');
  }
  if (inDbCheckFalse.length) {
    console.log(`Sample in DB but check flag not true (max ${inDbCheckFalse.length}):`);
    console.log(JSON.stringify(inDbCheckFalse, null, 2));
    console.log('');
  }

  console.log('========== Interpretation ==========');
  console.log(
    'If Excel "row 507418" is the last DATA row and row 1 is headers, you have 507417 data rows — matches DB.\n' +
      'If distinct keys < eligible lines, duplicates in the file explain the gap.\n' +
      'If "not in DB" > 0, those accounts+nidhh never matched a beneficiary row.\n'
  );

  await sequelize.close();
}

main().catch((e) => {
  console.error('FATAL:', e);
  process.exit(1);
});
