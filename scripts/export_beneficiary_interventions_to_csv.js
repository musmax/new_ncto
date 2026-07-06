/**
 * Export BeneficiaryIntervention records for a reliefId to CSV (streaming).
 *
 * Usage:
 *   node scripts/export_beneficiary_interventions_to_csv.js --reliefId 37 --out "c:\temp\beneficiary_interventions_37.csv"
 *
 * Optional:
 *   --batchSize 5000
 *   --startAfterId 0   (resume export by primary key)
 */
const path = require('path');
const fs = require('fs');
const { Op } = require('sequelize');

// Ensure we use DB_URL from .env without the "-test" suffix.
// src/config/config appends "-test" when NODE_ENV === "test".
if (!process.env.NODE_ENV || process.env.NODE_ENV === 'test') {
  process.env.NODE_ENV = 'development';
}

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { sequelize } = require('../src/config/database');
const { association } = require('../src/models');
const { BeneficiaryIntervention } = require('../src/models/beneficiaryIntervention.model');

function getArg(flag, fallback = undefined) {
  const idx = process.argv.indexOf(flag);
  if (idx === -1) return fallback;
  return process.argv[idx + 1] ?? fallback;
}

function toInt(value, fallback = null) {
  const n = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(n) ? n : fallback;
}

function csvEscape(value) {
  if (value === null || value === undefined) return '';
  const s = String(value);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

async function main() {
  const reliefId = toInt(getArg('--reliefId'));
  const batchSize = toInt(getArg('--batchSize', '5000'), 5000);
  const startAfterId = toInt(getArg('--startAfterId', '0'), 0);
  const outArg = getArg('--out');

  if (!reliefId) {
    throw new Error('Missing required args. Example: --reliefId 37 --out "c:\\temp\\beneficiary_interventions_37.csv"');
  }

  const outPath = outArg
    ? outArg
    : path.join(process.cwd(), `beneficiary_interventions_relief_${reliefId}.csv`);

  // Ensure model associations are registered (safe default)
  association();

  // Reduce console noise
  sequelize.options.logging = false;

  // eslint-disable-next-line no-console
  console.log(`Starting export. reliefId=${reliefId} batchSize=${batchSize} startAfterId=${startAfterId}`);
  // eslint-disable-next-line no-console
  console.log(`Writing to: ${outPath}`);

  await sequelize.authenticate();

  const outStream = fs.createWriteStream(outPath, { encoding: 'utf8' });
  const columns = Object.keys(BeneficiaryIntervention.rawAttributes);

  // header
  outStream.write(`${columns.join(',')}\r\n`);

  let lastId = startAfterId;
  let exported = 0;

  while (true) {
    // eslint-disable-next-line no-await-in-loop
    const rows = await BeneficiaryIntervention.findAll({
      where: { reliefId, id: { [Op.gt]: lastId } },
      order: [['id', 'ASC']],
      limit: batchSize,
      raw: true,
    });

    if (!rows.length) break;

    for (const row of rows) {
      const line = columns.map((c) => csvEscape(row[c])).join(',');
      outStream.write(`${line}\r\n`);
      lastId = row.id;
      exported += 1;
    }

    // eslint-disable-next-line no-console
    console.log(`Exported ${exported.toLocaleString()} row(s)... lastId=${lastId}`);
  }

  await new Promise((resolve, reject) => {
    outStream.end(() => resolve());
    outStream.on('error', reject);
  });

  await sequelize.close();
  // eslint-disable-next-line no-console
  console.log(`Done. Total exported: ${exported.toLocaleString()}`);
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Export failed.');
  // eslint-disable-next-line no-console
  if (err?.parent?.code) console.error('code:', err.parent.code);
  // eslint-disable-next-line no-console
  if (err?.parent?.sqlMessage) console.error('sqlMessage:', err.parent.sqlMessage);
  // eslint-disable-next-line no-console
  console.error(err);
  process.exitCode = 1;
});

