/**
 * Fast repair: update paidCycle from CSV TrancheStatus for beneficiaries ALREADY tagged.
 * Skips tag / name / location / bankCode / create — much lighter than full tag upload re-run.
 *
 * Usage:
 *   node scripts/repair_tagged_paid_cycle_from_csv.js new_approved_beneficiaries14062026.csv --tag=july-first-batch --reliefId=37
 *
 * Options:
 *   --flushSize=5000 --sqlChunk=1000
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const fs = require('fs');
const { parse } = require('csv-parse');
const { performance } = require('perf_hooks');
const { QueryTypes } = require('sequelize');

const { sequelize } = require('../src/config/database');
const {
  parseRecordToPending,
  makeKey,
  countExpectedRows,
} = require('../src/services/approvedPaymentUpload.service');
const {
  PENDING_FLUSH_SIZE,
  SQL_UPDATE_CHUNK,
} = require('../src/constants/tagUploadProcessing');

function parseArg(prefix, fallback = null) {
  const hit = process.argv.find((a) => a.startsWith(`${prefix}=`));
  return hit ? String(hit).split('=').slice(1).join('=').trim() : fallback;
}

function parsePositiveInt(raw, fallback) {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** paidCycle 0 → Tranche 1 due, 1 → Tranche 2, 2 → Tranche 3 */
function tranchePaymentRound(paidCycle) {
  const pc = paidCycle == null || paidCycle === '' ? 0 : Number(paidCycle);
  if (!Number.isFinite(pc) || pc < 0) return 'Other';
  if (pc === 0) return 'Tranche 1';
  if (pc === 1) return 'Tranche 2';
  if (pc === 2) return 'Tranche 3';
  return `Tranche ${pc + 1}`;
}

function bumpTrancheCount(counts, paidCycle) {
  const key = tranchePaymentRound(paidCycle);
  counts[key] = (counts[key] || 0) + 1;
}

/** Track unique beneficiary ids per tranche (avoids double-count when CSV repeats bank|account). */
function recordUniqueBeneficiary(uniqueByTranche, paidCycle, beneficiaryId) {
  const key = tranchePaymentRound(paidCycle);
  if (!uniqueByTranche[key]) uniqueByTranche[key] = new Set();
  uniqueByTranche[key].add(beneficiaryId);
}

function uniqueSetsToCounts(uniqueByTranche) {
  const counts = {};
  for (const [label, ids] of Object.entries(uniqueByTranche)) {
    counts[label] = ids.size;
  }
  return counts;
}

function printTrancheSummary(title, counts) {
  console.log(`\n  ${title}`);
  const order = [
    ['Tranche 1', 0],
    ['Tranche 2', 1],
    ['Tranche 3', 2],
  ];
  let total = 0;
  for (const [label, paidCycle] of order) {
    const n = counts[label] || 0;
    total += n;
    console.log(`    ${label} (paidCycle ${paidCycle}): ${n.toLocaleString()}`);
  }
  const known = new Set(order.map(([l]) => l));
  const otherKeys = Object.keys(counts).filter((k) => !known.has(k));
  for (const k of otherKeys.sort()) {
    total += counts[k];
    console.log(`    ${k}: ${counts[k].toLocaleString()}`);
  }
  console.log(`    Total:  ${total.toLocaleString()}`);
}

async function fetchDbTrancheBreakdown(tag, reliefId) {
  const rows = await sequelize.query(
    `
    SELECT
      COALESCE(rib.paidCycle, 0) AS paidCycle,
      COUNT(DISTINCT rb.id) AS cnt
    FROM real_beneficiaries rb
    INNER JOIN real_intervention_beneficiaries rib
      ON rib.realBeneficiaryId = rb.id
      AND rib.deletedAt IS NULL
      AND rib.reliefId = :reliefId
    WHERE rb.tag = :tag
    GROUP BY COALESCE(rib.paidCycle, 0)
    ORDER BY paidCycle
    `,
    { replacements: { tag, reliefId }, type: QueryTypes.SELECT }
  );

  const counts = {};
  for (const r of rows || []) {
    bumpTrancheCount(counts, r.paidCycle);
  }
  return counts;
}

function buildCaseUpdate(rows, reliefId) {
  const whenPaid = rows.map((r) => `WHEN ${r.realBeneficiaryId} THEN ${r.paidCycle}`).join(' ');
  const whenAmt = rows
    .map((r) => `WHEN ${r.realBeneficiaryId} THEN ${r.total_amount_paid}`)
    .join(' ');
  const idList = rows.map((r) => r.realBeneficiaryId).join(',');

  return `
    UPDATE real_intervention_beneficiaries
    SET
      paidCycle = CASE realBeneficiaryId ${whenPaid} END,
      total_amount_paid = CASE realBeneficiaryId ${whenAmt} END,
      updatedAt = NOW()
    WHERE reliefId = ${Number(reliefId)}
      AND realBeneficiaryId IN (${idList})
  `;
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

async function main() {
  const fileArg = process.argv.find((a) => /\.(csv|xlsx|xls)$/i.test(a));
  const filePath = fileArg ? path.resolve(process.cwd(), fileArg) : null;
  const tag = parseArg('--tag', 'july-first-batch');
  const reliefId = parsePositiveInt(parseArg('--reliefId'), 37);
  const pendingFlushSize = parsePositiveInt(parseArg('--flushSize'), PENDING_FLUSH_SIZE);
  const sqlUpdateChunk = parsePositiveInt(parseArg('--sqlChunk'), SQL_UPDATE_CHUNK);

  if (!filePath || !fs.existsSync(filePath)) {
    console.error('CSV path required');
    process.exit(1);
  }

  sequelize.options.logging = false;
  await sequelize.authenticate();

  const stats = {
    totalRead: 0,
    totalSkippedParse: 0,
    totalNotTagged: 0,
    totalNoIntervention: 0,
    totalUpdated: 0,
    totalBatches: 0,
    totalRowsExpected: 0,
  };
  const updatedByTrancheUnique = {};

  console.log(`[repair-paidCycle] file=${filePath}`);
  console.log(`[repair-paidCycle] tag="${tag}" reliefId=${reliefId} (tagged rows only, paidCycle update only)`);

  stats.totalRowsExpected = await countExpectedRows(filePath, 'text/csv');
  console.log(`[repair-paidCycle] expected rows ~${stats.totalRowsExpected.toLocaleString()}`);

  let pending = [];
  const started = performance.now();

  const flush = async () => {
    if (!pending.length) return;

    const rawChunk = pending.splice(0, pending.length);
    const byKey = new Map();
    for (const row of rawChunk) {
      byKey.set(makeKey(row.bankName, row.accountNo), row);
    }
    const chunk = Array.from(byKey.values());
    stats.totalBatches += 1;

    const accountNos = [...new Set(chunk.map((c) => c.accountNo))];
    const bankNames = [...new Set(chunk.map((c) => c.bankName))];

    const [benefRows] = await retryDb('Select tagged beneficiaries', () =>
      sequelize.query(
        `
        SELECT id, bankName, accountNo
        FROM real_beneficiaries
        WHERE tag = :tag
          AND accountNo IN (:accountNos)
          AND bankName IN (:bankNames)
        `,
        { replacements: { tag, accountNos, bankNames } }
      )
    );

    const keyToId = new Map();
    for (const r of benefRows || []) {
      keyToId.set(makeKey(r.bankName, String(r.accountNo)), r.id);
    }

    const taggedResolved = [];
    for (const row of chunk) {
      const id = keyToId.get(makeKey(row.bankName, row.accountNo));
      if (!id) {
        stats.totalNotTagged += 1;
        continue;
      }
      taggedResolved.push({ ...row, realBeneficiaryId: id });
    }

    if (!taggedResolved.length) return;

    const uniqIds = [...new Set(taggedResolved.map((r) => r.realBeneficiaryId))];
    const [intvRows] = await retryDb('Select interventions', () =>
      sequelize.query(
        `
        SELECT realBeneficiaryId
        FROM real_intervention_beneficiaries
        WHERE reliefId = :reliefId
          AND deletedAt IS NULL
          AND realBeneficiaryId IN (:ids)
        `,
        { replacements: { reliefId, ids: uniqIds } }
      )
    );

    const hasIntervention = new Set((intvRows || []).map((x) => x.realBeneficiaryId));
    const byBenefId = new Map();

    for (const row of taggedResolved) {
      if (!hasIntervention.has(row.realBeneficiaryId)) {
        stats.totalNoIntervention += 1;
        continue;
      }
      // Last CSV row wins when the same beneficiary appears more than once in the file.
      byBenefId.set(row.realBeneficiaryId, {
        realBeneficiaryId: row.realBeneficiaryId,
        paidCycle: row.paidCycle,
        total_amount_paid: row.total_amount_paid,
      });
    }

    const toUpdate = Array.from(byBenefId.values());
    for (const row of toUpdate) {
      recordUniqueBeneficiary(updatedByTrancheUnique, row.paidCycle, row.realBeneficiaryId);
    }

    for (let i = 0; i < toUpdate.length; i += sqlUpdateChunk) {
      const slice = toUpdate.slice(i, i + sqlUpdateChunk);
      const sql = buildCaseUpdate(slice, reliefId);
      const [, meta] = await retryDb('Update paidCycle', () => sequelize.query(sql));
      stats.totalUpdated += Number(meta?.affectedRows ?? meta?.rowCount ?? 0);
    }
  };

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
    stats.totalRead += 1;
    const parsed = parseRecordToPending(record);
    if (parsed.skip) {
      stats.totalSkippedParse += 1;
      continue;
    }

    pending.push(parsed.row);
    if (pending.length >= pendingFlushSize) {
      await flush();
    }

    if (stats.totalRead % 100000 === 0) {
      const pct =
        stats.totalRowsExpected > 0
          ? Math.min(99, Math.floor((stats.totalRead / stats.totalRowsExpected) * 100))
          : 0;
      const sec = ((performance.now() - started) / 1000).toFixed(0);
      console.log(
        `[repair-paidCycle] ~${pct}% read ${stats.totalRead.toLocaleString()} · updated ${stats.totalUpdated.toLocaleString()} · ${sec}s`
      );
    }
  }

  await flush();

  const sec = ((performance.now() - started) / 1000).toFixed(1);
  console.log('\n[repair-paidCycle] DONE');
  console.log(`  elapsed:              ${sec}s`);
  console.log(`  csv rows read:        ${stats.totalRead.toLocaleString()}`);
  console.log(`  skipped (bad row):    ${stats.totalSkippedParse.toLocaleString()}`);
  console.log(`  not tagged (skipped): ${stats.totalNotTagged.toLocaleString()}`);
  console.log(`  no intervention link: ${stats.totalNoIntervention.toLocaleString()}`);
  console.log(`  paidCycle rows updated: ${stats.totalUpdated.toLocaleString()}`);

  printTrancheSummary(
    'Updated this run (unique beneficiaries by tranche due):',
    uniqueSetsToCounts(updatedByTrancheUnique)
  );

  const dbBreakdown = await fetchDbTrancheBreakdown(tag, reliefId);
  printTrancheSummary(`In DB now (tag="${tag}", reliefId=${reliefId}):`, dbBreakdown);

  console.log('\n  Compare with SQL:');
  console.log(`    SELECT COALESCE(rib.paidCycle,0) AS tranche, COUNT(DISTINCT rb.id) AS beneficiary_count`);
  console.log(`    FROM real_beneficiaries rb`);
  console.log(`    INNER JOIN real_intervention_beneficiaries rib ON rib.realBeneficiaryId = rb.id`);
  console.log(`    WHERE rb.tag = '${tag}' AND rib.reliefId = ${reliefId} AND rib.deletedAt IS NULL`);
  console.log(`    GROUP BY COALESCE(rib.paidCycle,0) ORDER BY tranche;`);

  await sequelize.close();
}

main().catch((err) => {
  console.error('FATAL:', err.message || err);
  process.exit(1);
});
