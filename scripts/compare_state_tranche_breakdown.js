/**
 * Compare official per-state tranche breakdown CSV vs database counts.
 *
 * CSV columns (as in "States breakdown by trenches.csv"):
 *   col0 State, col2 First, col3 Second, col4 Third (1-based Excel-style).
 *
 * DB mapping:
 *   paidCycle 0 → EligibleForFirstTranche
 *   paidCycle 1 → EligibleForSecondTranche
 *   paidCycle 2 → EligibleForThirdTranche
 *
 * Query filters (both sides comparable):
 *   rb.isDueForPayment = 1
 *   optional: rb.isDueForPaymentCheck = 1 (--requirePaymentCheck, after repair file sync)
 *   rib.reliefId = --reliefId
 *   rib.deletedAt IS NULL
 *
 * Usage:
 *   node scripts/compare_state_tranche_breakdown.js "States breakdown by trenches.csv" --reliefId=37
 *   node scripts/compare_state_tranche_breakdown.js file.csv --reliefId=37 --requirePaymentCheck
 *   node scripts/compare_state_tranche_breakdown.js file.csv --reliefId=37 --onlyDiff
 *   node scripts/compare_state_tranche_breakdown.js file.csv --reliefId=37 --samplePerfect=5
 *     (print first N states that are correct on all 3 tranches; default 3)
 */

const path = require('path');

process.env.NODE_ENV = 'development';
process.env.DB_NAME = 'ncto';

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const fs = require('fs');
const { parse } = require('csv-parse/sync');

const { sequelize } = require('../src/config/database');
const { association } = require('../src/models');

const PAID_LABELS = {
  0: 'EligibleForFirstTranche',
  1: 'EligibleForSecondTranche',
  2: 'EligibleForThirdTranche',
};

function normalizeStateKey(name) {
  if (name == null) return '';
  return String(name)
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

function parseBreakdownNumber(raw) {
  if (raw == null) return 0;
  const s = String(raw).trim().replace(/^["']|["']$/g, '');
  if (!s || s === '-' || s === '—') return 0;
  const digits = s.replace(/[^\d]/g, '');
  if (!digits) return 0;
  return parseInt(digits, 10);
}

function loadBreakdownCsv(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const rows = parse(raw, {
    relax_column_count: true,
    skip_empty_lines: true,
    trim: true,
  });

  const fileByState = new Map();
  for (const row of rows) {
    if (!row.length) continue;
    const stateKey = normalizeStateKey(row[0]);
    if (!stateKey) continue;
    if (/^TOTAL/i.test(stateKey)) continue;
    if (/^STATE$/i.test(stateKey)) continue;
    if (/^\d+$/.test(stateKey)) continue;

    const c0 = parseBreakdownNumber(row[2]);
    const c1 = parseBreakdownNumber(row[3]);
    const c2 = parseBreakdownNumber(row[4]);
    fileByState.set(stateKey, { 0: c0, 1: c1, 2: c2 });
  }
  return fileByState;
}

async function main() {
  const reliefIdArg = process.argv.find((a) => /^--reliefId=/.test(a));
  const reliefId = reliefIdArg ? Number(String(reliefIdArg).split('=')[1]) : 37;
  const onlyDiff = process.argv.includes('--onlyDiff');
  const requirePaymentCheck = process.argv.includes('--requirePaymentCheck');

  const fileArg = process.argv.find((a) => /\.csv$/i.test(a));
  const file = fileArg ? path.resolve(process.cwd(), fileArg) : null;

  if (!file || !fs.existsSync(file)) {
    console.error('Usage: node scripts/compare_state_tranche_breakdown.js "States breakdown by trenches.csv" --reliefId=37');
    process.exit(1);
  }
  if (!Number.isFinite(reliefId) || reliefId <= 0) {
    console.error('Invalid --reliefId');
    process.exit(1);
  }

  const fileByState = loadBreakdownCsv(file);

  association();
  sequelize.options.logging = false;
  await sequelize.authenticate();

  const checkClause = requirePaymentCheck ? 'AND rb.isDueForPaymentCheck = 1' : '';

  const [dbRows] = await sequelize.query(
    `
    SELECT
      UPPER(TRIM(REPLACE(rb.stateOfResidence, '  ', ' '))) AS stateKey,
      rib.paidCycle AS paidCycle,
      COUNT(*) AS cnt
    FROM real_intervention_beneficiaries rib
    INNER JOIN real_beneficiaries rb ON rb.id = rib.realBeneficiaryId
    WHERE rb.isDueForPayment = 1
      ${checkClause}
      AND rib.reliefId = :reliefId
      AND rib.deletedAt IS NULL
    GROUP BY stateKey, rib.paidCycle
    ORDER BY stateKey, rib.paidCycle
    `,
    { replacements: { reliefId } }
  );

  const dbByState = new Map();
  for (const r of dbRows || []) {
    const key = normalizeStateKey(r.stateKey);
    if (!key) continue;
    if (!dbByState.has(key)) dbByState.set(key, { 0: 0, 1: 0, 2: 0, null: 0, other: 0 });
    const m = dbByState.get(key);
    const pc = r.paidCycle;
    const n = Number(r.cnt);
    if (pc === null || pc === undefined) m.null += n;
    else if (pc === 0 || pc === 1 || pc === 2) m[pc] += n;
    else m.other += n;
  }

  const allStates = new Set([...fileByState.keys(), ...dbByState.keys()]);
  const sortedStates = [...allStates].sort();

  /** @type {{ state: string, wrongTranches: number, structural: boolean, rows: { tranche: string, file: number, db: number, delta: number }[] }[]} */
  const stateBlocks = [];
  for (const state of sortedStates) {
    const f = fileByState.get(state);
    const d = dbByState.get(state) || { 0: 0, 1: 0, 2: 0, null: 0, other: 0 };
    const structural = d.null > 0 || d.other > 0;
    const blockRows = [];
    let wrongTranches = 0;
    for (const pc of [0, 1, 2]) {
      const fn = f ? f[pc] : 0;
      const dn = d[pc] ?? 0;
      const delta = dn - fn;
      blockRows.push({ tranche: PAID_LABELS[pc], file: fn, db: dn, delta });
      if (fn !== dn) wrongTranches++;
    }
    stateBlocks.push({ state, wrongTranches, structural, rows: blockRows });
  }

  const perfect = stateBlocks.filter((s) => s.wrongTranches === 0 && !s.structural);
  /** All three file-vs-db counts match but DB still has rows in paidCycle NULL or not 0/1/2 */
  const zeroDiffButStructural = stateBlocks.filter((s) => s.wrongTranches === 0 && s.structural);
  const off1 = stateBlocks.filter((s) => s.wrongTranches === 1);
  const off2 = stateBlocks.filter((s) => s.wrongTranches === 2);
  const off3 = stateBlocks.filter((s) => s.wrongTranches === 3);
  const structuralWithWrong = stateBlocks.filter((s) => s.structural && s.wrongTranches > 0);

  const samplePerfectArg = process.argv.find((a) => /^--samplePerfect=/.test(a));
  const samplePerfectN = samplePerfectArg
    ? Math.min(50, Math.max(0, Number(String(samplePerfectArg).split('=')[1]) || 0))
    : 3;

  const rowsOut = [];
  for (const state of sortedStates) {
    const f = fileByState.get(state);
    const d =
      dbByState.get(state) || ({ 0: 0, 1: 0, 2: 0, null: 0, other: 0 });

    for (const pc of [0, 1, 2]) {
      const fn = f ? f[pc] : 0;
      const dn = d[pc] ?? 0;
      const delta = dn - fn;
      const row = { state, tranche: PAID_LABELS[pc], file: fn, db: dn, delta };
      if (onlyDiff) {
        if (fn !== dn) rowsOut.push(row);
      } else {
        rowsOut.push(row);
      }
    }

    if ((d.null > 0 || d.other > 0) && !onlyDiff) {
      if (d.null > 0) {
        rowsOut.push({
          state,
          tranche: 'paidCycle NULL',
          file: '—',
          db: d.null,
          delta: '—',
        });
      }
      if (d.other > 0) {
        rowsOut.push({
          state,
          tranche: 'paidCycle not 0/1/2',
          file: '—',
          db: d.other,
          delta: '—',
        });
      }
    }
    if ((d.null > 0 || d.other > 0) && onlyDiff) {
      if (d.null > 0) {
        rowsOut.push({
          state,
          tranche: 'paidCycle NULL',
          file: 0,
          db: d.null,
          delta: d.null,
        });
      }
      if (d.other > 0) {
        rowsOut.push({
          state,
          tranche: 'paidCycle not 0/1/2',
          file: 0,
          db: d.other,
          delta: d.other,
        });
      }
    }
  }

  console.log(`reliefId=${reliefId} | CSV: ${path.basename(file)}`);
  console.log(
    `Filters: isDueForPayment=1${requirePaymentCheck ? ', isDueForPaymentCheck=1' : ''}, reliefId=${reliefId}, rib.deletedAt IS NULL\n`
  );

  const pad = (s, w) => String(s).padEnd(w);
  const fmtDelta = (n) => (n >= 0 ? `+${n}` : String(n));

  console.log('=== STATE-LEVEL SUMMARY (file vs DB for tranches 0/1/2) ===\n');
  console.log(
    `States CORRECT on all three tranches (Δ=0 each, no paidCycle NULL / not 0–2): ${perfect.length}`
  );
  console.log(`States with 3× match but DB still has NULL or non 0–2 cycles: ${zeroDiffButStructural.length}`);
  console.log(`States with mismatch on ONE tranche:            ${off1.length}`);
  console.log(`States with mismatch on TWO tranches:            ${off2.length}`);
  console.log(`States with mismatch on ALL THREE tranches:     ${off3.length}`);
  if (structuralWithWrong.length) {
    console.log(`(Of those, also have NULL/non 0–2 rows:        ${structuralWithWrong.length} states — see table below.)`);
  }
  console.log(
    `\nTotal state keys (CSV ∪ DB): ${sortedStates.length} | Sum of buckets: ${perfect.length + zeroDiffButStructural.length + off1.length + off2.length + off3.length}\n`
  );

  if (perfect.length && samplePerfectN > 0) {
    console.log(`--- Sample of correct states (first ${Math.min(samplePerfectN, perfect.length)} of ${perfect.length}) ---\n`);
    for (const s of perfect.slice(0, samplePerfectN)) {
      for (const line of s.rows) {
        console.log(
          `${pad(s.state, 28)} ${pad(line.tranche, 28)} ${pad(line.file, 8)} ${pad(line.db, 8)} ${fmtDelta(line.delta)}`
        );
      }
      console.log('');
    }
  }

  if (onlyDiff) {
    console.log('=== ROWS WHERE file count ≠ db (per tranche) OR structural issues ===\n');
  } else {
    console.log('=== FULL COMPARISON (every state × tranche) ===\n');
  }

  console.log(`${pad('state', 28)} ${pad('tranche', 28)} ${pad('file', 8)} ${pad('db', 8)} delta`);
  console.log(`${'-'.repeat(28)} ${'-'.repeat(28)} ${'-'.repeat(8)} ${'-'.repeat(8)} ------`);
  for (const r of rowsOut) {
    const d =
      typeof r.delta === 'number'
        ? `${r.delta >= 0 ? '+' : ''}${r.delta}`
        : String(r.delta);
    console.log(
      `${pad(r.state, 28)} ${pad(r.tranche, 28)} ${pad(r.file, 8)} ${pad(r.db, 8)} ${d}`
    );
  }

  console.log('\n---');
  console.log(
    `States in CSV: ${fileByState.size} | States in DB (with any count): ${[...dbByState.keys()].filter((k) => {
      const x = dbByState.get(k);
      return x[0] + x[1] + x[2] + x.null + x.other > 0;
    }).length}`
  );
  console.log('---\n');

  await sequelize.close();
}

main().catch((err) => {
  console.error('FATAL:', err);
  process.exit(1);
});
