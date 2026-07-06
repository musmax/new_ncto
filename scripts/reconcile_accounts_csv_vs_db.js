/**
 * Explain gaps between approved_for_payment.csv and DB (same filters as compare_state_tranche_breakdown):
 *   isDueForPayment = 1, reliefId, rib.deletedAt IS NULL
 *
 * For each DB row, classify using **account number only** (matches repair_beneficiary_csv_account_match.js):
 *   - aligned: CSV has same account with same state + same paidCycle (after normalize)
 *   - not_in_csv: account not in file at all
 *   - wrong_state: in CSV but State ≠ DB stateOfResidence
 *   - wrong_tranche: state matches but paidCycle differs
 *   - wrong_both: state and tranche differ from CSV
 *
 * When DB count > file for a state×tranche, the extra rows are usually **not_in_csv** (extra people in DB)
 * or **wrong_state** (CSV attributes them to another state).
 *
 * Usage:
 *   node scripts/reconcile_accounts_csv_vs_db.js approved_for_payment.csv --reliefId=37
 *   node scripts/reconcile_accounts_csv_vs_db.js approved_for_payment.csv --reliefId=37 --byState=KANO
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

function normalizeAccountNo(value) {
  const raw = normalizeString(value);
  const digits = raw ? raw.replace(/[^\d]/g, '') : null;
  return digits && digits.length ? digits : null;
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

function normalizeStateKey(name) {
  if (name == null) return '';
  return String(name)
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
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

async function loadCsvAccountMap(filePath) {
  /** @type {Map<string, { stateKey: string, paidCycle: number }>} last row wins */
  const map = new Map();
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

  let lines = 0;
  let skipped = 0;
  for await (const record of parser) {
    lines++;
    const accountNo = normalizeAccountNo(
      pickField(record, ['AccountNumber', 'ACCOUNT', 'accountNo', 'account_no', 'acct'])
    );
    if (!accountNo) {
      skipped++;
      continue;
    }
    const trancheRaw = pickField(record, ['TrancheStatus', 'trancheStatus', 'TRANCHE_STATUS']);
    let paidCycle = trancheStatusToPaidCycle(trancheRaw);
    if (paidCycle === null) {
      const payRaw = pickField(record, ['PaymentStatus', 'paymentStatus', 'PAYMENT_STATUS']);
      paidCycle = paymentStatusToPaidCycle(payRaw);
    }
    if (paidCycle === null) {
      skipped++;
      continue;
    }
    const stateKey = normalizeStateKey(pickField(record, ['State']));
    map.set(accountNo, { stateKey: stateKey || '', paidCycle });
  }

  return { map, lines, skipped };
}

async function main() {
  const reliefIdArg = process.argv.find((a) => /^--reliefId=/.test(a));
  const reliefId = reliefIdArg ? Number(String(reliefIdArg).split('=')[1]) : 37;
  const byStateArg = process.argv.find((a) => /^--byState=/.test(a));
  const filterState = byStateArg ? normalizeStateKey(String(byStateArg).split('=')[1]) : null;

  const fileArg = process.argv.find((a) => a.toLowerCase().endsWith('.csv'));
  const file = fileArg ? path.resolve(process.cwd(), fileArg) : null;

  if (!file || !fs.existsSync(file)) {
    console.error('Usage: node scripts/reconcile_accounts_csv_vs_db.js approved_for_payment.csv --reliefId=37 [--byState=KANO]');
    process.exit(1);
  }

  association();
  sequelize.options.logging = false;
  await sequelize.authenticate();

  console.log('Loading CSV into account map (last row wins per account)...');
  const { map: csvByAccount, lines, skipped } = await loadCsvAccountMap(file);
  console.log(`CSV lines: ${lines.toLocaleString()} | accounts in map: ${csvByAccount.size.toLocaleString()} | skipped (no acct/tranche): ${skipped.toLocaleString()}\n`);

  const [dbRows] = await sequelize.query(
    `
    SELECT
      rb.id AS benefId,
      rb.accountNo,
      UPPER(TRIM(REPLACE(rb.stateOfResidence, '  ', ' '))) AS dbStateKey,
      rib.paidCycle AS dbPaidCycle
    FROM real_intervention_beneficiaries rib
    INNER JOIN real_beneficiaries rb ON rb.id = rib.realBeneficiaryId
    WHERE rb.isDueForPayment = 1
      AND rib.reliefId = :reliefId
      AND rib.deletedAt IS NULL
    `,
    { replacements: { reliefId } }
  );

  const bucket = {
    aligned: 0,
    not_in_csv: 0,
    wrong_state: 0,
    wrong_tranche: 0,
    wrong_both: 0,
  };

  /** dbState|dbCycle -> bucket -> count (for where DB is "high") */
  const byDbSlice = new Map();

  function keySlice(state, cycle) {
    return `${state}|${cycle}`;
  }

  for (const r of dbRows || []) {
    const acct = normalizeAccountNo(r.accountNo);
    if (!acct) continue;
    const dbState = normalizeStateKey(r.dbStateKey);
    const dbCycle = r.dbPaidCycle == null ? null : Number(r.dbPaidCycle);
    if (filterState && dbState !== filterState) continue;

    const csv = csvByAccount.get(acct);
    let label = 'aligned';
    if (!csv) {
      label = 'not_in_csv';
    } else {
      const stOk = csv.stateKey === dbState;
      const cyOk = csv.paidCycle === dbCycle;
      if (!stOk && !cyOk) label = 'wrong_both';
      else if (!stOk) label = 'wrong_state';
      else if (!cyOk) label = 'wrong_tranche';
    }

    bucket[label]++;

    const k = keySlice(dbState, dbCycle);
    if (!byDbSlice.has(k)) {
      byDbSlice.set(k, {
        aligned: 0,
        not_in_csv: 0,
        wrong_state: 0,
        wrong_tranche: 0,
        wrong_both: 0,
      });
    }
    byDbSlice.get(k)[label]++;
  }

  console.log(`reliefId=${reliefId} | DB rows scanned: ${(dbRows || []).length.toLocaleString()}${filterState ? ` | filter dbState=${filterState}` : ''}\n`);
  console.log('=== GLOBAL (each DB row counted once) ===');
  console.log(JSON.stringify(bucket, null, 2));
  console.log(
    '\nInterpretation when compare script shows DB > file for a state:\n' +
      '  • not_in_csv  — beneficiary is due+linked in DB but that account never appears in this CSV (extra seed/import).\n' +
      '  • wrong_state — account is in CSV under a *different* state (your DB state bucket gets fewer from CSV, another state gets them).\n' +
      '  • wrong_tranche — same; repair script should fix if you re-run it (CSV vs RIB paidCycle).\n' +
      '  • aligned       — matches CSV for account+state+cycle.\n'
  );

  if (!filterState && byDbSlice.size <= 200) {
    console.log('=== Per DB state|paidCycle (top slices with not_in_csv or wrong_state) ===\n');
    const arr = [...byDbSlice.entries()]
      .map(([k, b]) => ({ k, ...b, excess: b.not_in_csv + b.wrong_state + b.wrong_both + b.wrong_tranche }))
      .filter((x) => x.excess > 0)
      .sort((a, b) => b.excess - a.excess)
      .slice(0, 40);
    for (const x of arr) {
      console.log(`${x.k}  notInCsv=${x.not_in_csv} wrongState=${x.wrong_state} wrongTranche=${x.wrong_tranche} wrongBoth=${x.wrong_both} aligned=${x.aligned}`);
    }
  }

  await sequelize.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
