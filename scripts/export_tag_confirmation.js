/**
 * Export tagged beneficiaries for client confirmation before approval/payment.
 *
 * Default cohort: july-first-batch (relief 37).
 *
 * Usage:
 *   node scripts/export_tag_confirmation.js
 *   node scripts/export_tag_confirmation.js --tag=july-first-batch --reliefId=37
 *   node scripts/export_tag_confirmation.js --out ./exports/july-first-batch-confirmation.csv
 *
 * Output columns:
 *   name, state, trancheToPay, bankCode, bankName, accountNumber
 */

const fs = require('fs');
const path = require('path');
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

function csvEscape(value) {
  if (value === null || value === undefined) return '';
  const s = String(value);
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function trancheToPayLabel(paidCycle) {
  const pc = paidCycle == null || paidCycle === '' ? 0 : Number(paidCycle);
  if (!Number.isFinite(pc) || pc <= 0) return 'First Tranche';
  if (pc === 1) return 'Second Tranche';
  if (pc === 2) return 'Third Tranche';
  return `Tranche ${pc + 1}`;
}

const HEADERS = ['name', 'state', 'trancheToPay', 'bankCode', 'bankName', 'accountNumber'];

async function fetchBatch({ tag, reliefId, lastId, batchSize }) {
  return sequelize.query(
    `
    SELECT
      rb.id,
      rb.fullName AS name,
      rb.stateOfResidence AS state,
      rib.paidCycle,
      rb.bankCode,
      rb.bankName,
      rb.accountNo AS accountNumber
    FROM real_beneficiaries rb
    INNER JOIN real_intervention_beneficiaries rib
      ON rib.realBeneficiaryId = rb.id
      AND rib.reliefId = :reliefId
      AND rib.deletedAt IS NULL
    WHERE rb.tag = :tag
      AND rb.id > :lastId
    ORDER BY rb.id
    LIMIT :batchSize
    `,
    {
      replacements: { tag, reliefId, lastId, batchSize },
      type: QueryTypes.SELECT,
    }
  );
}

async function main() {
  const tag = parseArg('--tag', 'july-first-batch');
  const reliefId = parsePositiveInt(parseArg('--reliefId'), 37);
  const batchSize = parsePositiveInt(parseArg('--batchSize'), 10000);

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const safeTag = tag.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 80);
  const defaultOut = path.join(process.cwd(), 'exports', `${safeTag}-confirmation-${stamp}.csv`);
  const outPath = path.resolve(parseArg('--out', defaultOut));

  sequelize.options.logging = false;
  await sequelize.authenticate();

  const [countRow] = await sequelize.query(
    `
    SELECT COUNT(*) AS cnt
    FROM real_beneficiaries rb
    INNER JOIN real_intervention_beneficiaries rib
      ON rib.realBeneficiaryId = rb.id
      AND rib.reliefId = :reliefId
      AND rib.deletedAt IS NULL
    WHERE rb.tag = :tag
    `,
    { replacements: { tag, reliefId }, type: QueryTypes.SELECT }
  );
  const total = Number(countRow?.cnt ?? 0);

  console.log(`[export-confirmation] tag="${tag}" reliefId=${reliefId} rows=${total.toLocaleString()}`);
  console.log(`[export-confirmation] output=${outPath}`);

  if (!total) {
    console.warn('[export-confirmation] No rows found.');
    await sequelize.close();
    return;
  }

  const dir = path.dirname(outPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const stream = fs.createWriteStream(outPath, { encoding: 'utf8' });
  stream.write(`${HEADERS.map(csvEscape).join(',')}\r\n`);

  const trancheCounts = { 'First Tranche': 0, 'Second Tranche': 0, 'Third Tranche': 0, other: 0 };
  let lastId = 0;
  let exported = 0;
  const started = Date.now();

  while (true) {
    const rows = await fetchBatch({ tag, reliefId, lastId, batchSize });
    if (!rows.length) break;

    for (const row of rows) {
      const trancheLabel = trancheToPayLabel(row.paidCycle);
      if (trancheCounts[trancheLabel] != null) trancheCounts[trancheLabel] += 1;
      else trancheCounts.other += 1;

      const line = [
        row.name ?? '',
        row.state ?? '',
        trancheLabel,
        row.bankCode ?? '',
        row.bankName ?? '',
        row.accountNumber ?? '',
      ]
        .map(csvEscape)
        .join(',');

      stream.write(`${line}\r\n`);
      exported += 1;
    }

    lastId = rows[rows.length - 1].id;
    if (exported % 50000 === 0 || rows.length < batchSize) {
      const sec = ((Date.now() - started) / 1000).toFixed(1);
      console.log(`[export-confirmation] ${exported.toLocaleString()} rows (${sec}s)`);
    }
    if (rows.length < batchSize) break;
  }

  await new Promise((resolve, reject) => {
    stream.end(() => resolve());
    stream.on('error', reject);
  });

  const sec = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`\n[export-confirmation] DONE ${exported.toLocaleString()} rows in ${sec}s`);
  console.log(`[export-confirmation] File: ${outPath}`);
  console.log('[export-confirmation] By tranche:');
  console.log(`  First Tranche:  ${trancheCounts['First Tranche'].toLocaleString()}`);
  console.log(`  Second Tranche: ${trancheCounts['Second Tranche'].toLocaleString()}`);
  console.log(`  Third Tranche:  ${trancheCounts['Third Tranche'].toLocaleString()}`);
  if (trancheCounts.other) {
    console.log(`  Other:          ${trancheCounts.other.toLocaleString()}`);
  }

  await sequelize.close();
}

main().catch((err) => {
  console.error('FATAL:', err.message || err);
  process.exit(1);
});
