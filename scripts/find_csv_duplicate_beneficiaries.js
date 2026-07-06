/**
 * Find duplicate bank|account rows in approved-payment CSV + reconcile vs DB.
 *
 * Usage:
 *   node scripts/find_csv_duplicate_beneficiaries.js new_approved_beneficiaries14062026.csv
 *   node scripts/find_csv_duplicate_beneficiaries.js file.csv --out exports/csv_duplicates.csv
 *   node scripts/find_csv_duplicate_beneficiaries.js file.csv --proof exports/july-first-batch-proof.csv --tag=july-first-batch --reliefId=37
 */

const path = require('path');
const fs = require('fs');
const { parse } = require('csv-parse');
const { QueryTypes } = require('sequelize');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { sequelize } = require('../src/config/database');

function parseArg(prefix, fallback = null) {
  const hit = process.argv.find((a) => a.startsWith(`${prefix}=`));
  return hit ? String(hit).split('=').slice(1).join('=').trim() : fallback;
}

function parsePositiveInt(raw, fallback) {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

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

function normalizeHeaderKey(key) {
  return String(key ?? '')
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
    const realKey = normMap.get(normalizeHeaderKey(c));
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
  const n = parseInt(v, 10);
  if (Number.isFinite(n) && n >= 1 && n <= 3) return n - 1;
  return null;
}

function paymentStatusToPaidCycle(raw) {
  const v = String(raw == null ? '' : raw).trim();
  if (v === 'First' || v === '1' || v === 'first') return 0;
  if (v === 'Second' || v === '2' || v === 'second') return 1;
  if (v === 'Third' || v === '3' || v === 'third') return 2;
  return null;
}

function resolvePaidCycle(record) {
  const trancheRaw = pickField(record, ['TrancheStatus', 'trancheStatus', 'TRANCHE_STATUS']);
  let paidCycle = trancheStatusToPaidCycle(trancheRaw);
  if (paidCycle !== null) return paidCycle;
  const payRaw = pickField(record, ['PaymentStatus', 'paymentStatus', 'PAYMENT_STATUS']);
  return paymentStatusToPaidCycle(payRaw);
}

function makeKey(bankName, accountNo) {
  return `${(bankName || '').trim().toLowerCase()}|${(accountNo || '').trim()}`;
}

function trancheLabel(paidCycle) {
  const pc = paidCycle == null ? 0 : Number(paidCycle);
  if (pc === 0) return 'Tranche 1';
  if (pc === 1) return 'Tranche 2';
  if (pc === 2) return 'Tranche 3';
  return `Tranche ${pc + 1}`;
}

function csvEscape(value) {
  if (value === null || value === undefined) return '';
  const s = String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

async function fetchDbTrancheBreakdown(tag, reliefId) {
  const rows = await sequelize.query(
    `
    SELECT COALESCE(rib.paidCycle, 0) AS paidCycle, COUNT(DISTINCT rb.id) AS cnt
    FROM real_beneficiaries rb
    INNER JOIN real_intervention_beneficiaries rib
      ON rib.realBeneficiaryId = rb.id AND rib.deletedAt IS NULL AND rib.reliefId = :reliefId
    WHERE rb.tag = :tag
    GROUP BY COALESCE(rib.paidCycle, 0)
    ORDER BY paidCycle
    `,
    { replacements: { tag, reliefId }, type: QueryTypes.SELECT }
  );
  const counts = {};
  let total = 0;
  for (const r of rows || []) {
    const label = trancheLabel(r.paidCycle);
    counts[label] = Number(r.cnt);
    total += Number(r.cnt);
  }
  counts.__total = total;
  return counts;
}

async function main() {
  const fileArg = process.argv.find((a) => /\.csv$/i.test(a));
  const filePath = fileArg ? path.resolve(process.cwd(), fileArg) : null;
  const outPath = parseArg('--out');
  const proofPath = parseArg('--proof');
  const tag = parseArg('--tag', 'july-first-batch');
  const reliefId = parsePositiveInt(parseArg('--reliefId'), 37);

  if (!filePath || !fs.existsSync(filePath)) {
    console.error('CSV path required');
    process.exit(1);
  }

  const stats = {
    totalLines: 0,
    skippedNoBankOrAccount: 0,
    skippedUnknownTranche: 0,
    eligibleLines: 0,
  };
  const trancheLineCounts = {};
  const trancheUniqueCounts = {};
  const uniqueByTranche = { 'Tranche 1': new Set(), 'Tranche 2': new Set(), 'Tranche 3': new Set() };
  /** @type {Map<string, object[]>} */
  const byKey = new Map();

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

  let lineNo = 1;
  for await (const record of parser) {
    lineNo += 1;
    stats.totalLines += 1;

    const bankName = normalizeBankName(pickField(record, ['BankName', 'BANK', 'bankName']));
    const accountNo = normalizeAccountNo(
      pickField(record, ['AccountNumber', 'ACCOUNT', 'accountNo', 'acct'])
    );

    if (!bankName || !accountNo) {
      stats.skippedNoBankOrAccount += 1;
      continue;
    }

    const paidCycle = resolvePaidCycle(record);
    if (paidCycle === null) {
      stats.skippedUnknownTranche += 1;
      continue;
    }

    stats.eligibleLines += 1;
    const label = trancheLabel(paidCycle);
    trancheLineCounts[label] = (trancheLineCounts[label] || 0) + 1;

    const key = makeKey(bankName, accountNo);
    const entry = {
      lineNo,
      name: pickField(record, ['Name', 'AccountName']) || '',
      state: pickField(record, ['State']) || '',
      bankName,
      accountNo,
      trancheStatus: pickField(record, ['TrancheStatus', 'trancheStatus']) || '',
      paidCycle,
      trancheLabel: label,
      processingCategory: pickField(record, ['Processing_Category', 'processing_category']) || '',
    };

    if (!byKey.has(key)) byKey.set(key, [entry]);
    else byKey.get(key).push(entry);

    if (uniqueByTranche[label]) uniqueByTranche[label].add(key);
    else uniqueByTranche[label] = new Set([key]);
  }

  for (const [label, set] of Object.entries(uniqueByTranche)) {
    if (set) trancheUniqueCounts[label] = set.size;
  }

  const duplicates = [...byKey.entries()].filter(([, occ]) => occ.length > 1);
  let extraDuplicateLines = 0;
  for (const [, occ] of duplicates) extraDuplicateLines += occ.length - 1;

  console.log(`[duplicates] file=${filePath}`);
  console.log(`[duplicates] CSV data lines parsed:     ${stats.totalLines.toLocaleString()}`);
  console.log(`[duplicates] skipped (no bank/account): ${stats.skippedNoBankOrAccount.toLocaleString()}`);
  console.log(`[duplicates] skipped (bad tranche):      ${stats.skippedUnknownTranche.toLocaleString()}`);
  console.log(`[duplicates] eligible CSV lines:         ${stats.eligibleLines.toLocaleString()}`);
  console.log(`[duplicates] unique bank|account keys:   ${byKey.size.toLocaleString()}`);
  console.log(`[duplicates] keys appearing 2+ times:    ${duplicates.length.toLocaleString()}`);
  console.log(`[duplicates] extra repeat lines:        ${extraDuplicateLines.toLocaleString()}`);

  console.log('\n  CSV by tranche (eligible lines vs unique people):');
  for (const label of ['Tranche 1', 'Tranche 2', 'Tranche 3']) {
    console.log(
      `    ${label}: ${(trancheLineCounts[label] || 0).toLocaleString()} lines · ${(trancheUniqueCounts[label] || 0).toLocaleString()} unique`
    );
  }

  let dbCounts = null;
  try {
    sequelize.options.logging = false;
    await sequelize.authenticate();
    dbCounts = await fetchDbTrancheBreakdown(tag, reliefId);
    console.log(`\n  DB tagged "${tag}" reliefId=${reliefId}:`);
    for (const label of ['Tranche 1', 'Tranche 2', 'Tranche 3']) {
      console.log(`    ${label}: ${(dbCounts[label] || 0).toLocaleString()}`);
    }
    console.log(`    Total:  ${(dbCounts.__total || 0).toLocaleString()}`);
  } catch (e) {
    console.warn(`\n  (DB compare skipped: ${e.message})`);
  }

  if (duplicates.length) {
    console.log('\n  Sample duplicate keys (first 10):');
    for (const [, occ] of duplicates.slice(0, 10)) {
      const f = occ[0];
      console.log(`    ${f.name} | ${f.bankName} | ${f.accountNo} | ${occ.length}x lines ${occ.map((o) => o.lineNo).join(', ')}`);
    }
  } else {
    console.log('\n  No duplicate bank|account in CSV — each person appears once in the file.');
  }

  if (extraDuplicateLines === 0 && dbCounts) {
    const csvUniqueTotal = byKey.size;
    const dbTotal = dbCounts.__total || 0;
    const gap = stats.eligibleLines - csvUniqueTotal;
    console.log('\n  Reconciliation:');
    console.log(`    CSV eligible lines:     ${stats.eligibleLines.toLocaleString()}`);
    console.log(`    CSV unique people:      ${csvUniqueTotal.toLocaleString()}`);
    console.log(`    DB unique tagged:       ${dbTotal.toLocaleString()}`);
    if (gap === 0 && csvUniqueTotal === dbTotal) {
      console.log('    ✓ CSV unique count matches DB — data is consistent.');
    } else if (gap > 0) {
      console.log(`    Note: ${gap.toLocaleString()} extra CSV lines are repeat bank|account entries (listed in --out export).`);
    } else if (csvUniqueTotal !== dbTotal) {
      console.log(`    Note: CSV unique (${csvUniqueTotal.toLocaleString()}) vs DB (${dbTotal.toLocaleString()}) — check untagged or missing intervention links.`);
    }
  }

  if (outPath && duplicates.length) {
    const lines = [
      'appearances,lineNumbers,name,state,bankName,accountNo,trancheStatusValues,paidCycleValues,processingCategories',
    ];
    for (const [, occ] of duplicates) {
      const f = occ[0];
      lines.push(
        [
          occ.length,
          occ.map((o) => o.lineNo).join('|'),
          f.name,
          f.state,
          f.bankName,
          f.accountNo,
          occ.map((o) => o.trancheStatus).join('|'),
          occ.map((o) => o.paidCycle).join('|'),
          occ.map((o) => o.processingCategory).join(' || '),
        ]
          .map(csvEscape)
          .join(',')
      );
    }
    const resolved = path.resolve(outPath);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    fs.writeFileSync(resolved, `${lines.join('\n')}\n`, 'utf8');
    console.log(`\nWrote ${duplicates.length} duplicate keys → ${resolved}`);
  }

  if (proofPath) {
    const resolved = path.resolve(proofPath);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    const proofLines = [
      'metric,tranche1,tranche2,tranche3,total,notes',
      [
        'CSV eligible lines',
        trancheLineCounts['Tranche 1'] || 0,
        trancheLineCounts['Tranche 2'] || 0,
        trancheLineCounts['Tranche 3'] || 0,
        stats.eligibleLines,
        'All parseable rows in file',
      ].join(','),
      [
        'CSV unique people (bank+account)',
        trancheUniqueCounts['Tranche 1'] || 0,
        trancheUniqueCounts['Tranche 2'] || 0,
        trancheUniqueCounts['Tranche 3'] || 0,
        byKey.size,
        'One row per person in CSV',
      ].join(','),
      [
        'DB tagged beneficiaries',
        dbCounts?.['Tranche 1'] || '',
        dbCounts?.['Tranche 2'] || '',
        dbCounts?.['Tranche 3'] || '',
        dbCounts?.__total || '',
        `tag=${tag} reliefId=${reliefId}`,
      ].join(','),
      [
        'Duplicate CSV keys (2+ lines)',
        '',
        '',
        '',
        duplicates.length,
        `Extra repeat lines: ${extraDuplicateLines}`,
      ].join(','),
    ];
    fs.writeFileSync(resolved, `${proofLines.join('\n')}\n`, 'utf8');
    console.log(`Wrote reconciliation proof → ${resolved}`);
  }

  if (sequelize) await sequelize.close().catch(() => {});
}

main().catch((err) => {
  console.error('FATAL:', err.message || err);
  process.exit(1);
});
