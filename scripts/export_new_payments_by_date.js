/**
 * Export new_payments (+ beneficiary) for a createdAt date range — client / Remita follow-up layout.
 *
 * Usage:
 *   node scripts/export_new_payments_by_date.js --from 2026-05-25 --to 2026-05-27
 *   node scripts/export_new_payments_by_date.js --from 2026-05-25 --to 2026-05-27 --format csv
 *   node scripts/export_new_payments_by_date.js --from 2026-05-25 --to 2026-05-27 --status processing,success,initiated
 *   node scripts/export_new_payments_by_date.js --from 2026-05-25 --to 2026-05-27 --reliefId 37
 *
 * Options:
 *   --from         Start date YYYY-MM-DD (required)
 *   --to           End date YYYY-MM-DD (required, inclusive)
 *   --out          Output path (default: ./exports/new-payments-<from>-<to>.<ext>)
 *   --format       xlsx | csv (default: csv — faster for large exports)
 *   --batchSize    Rows per fetch (default: 10000)
 *   --status       Comma-separated statuses (default: all). e.g. initiated,processing,success
 *   --reliefId     Optional relief filter
 *   --schedulerId  Optional scheduler filter
 */
const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');
const { QueryTypes } = require('sequelize');

if (!process.env.NODE_ENV || process.env.NODE_ENV === 'test') {
  process.env.NODE_ENV = 'development';
}
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { sequelize } = require('../src/config/database');

const HEADERS = [
  'fullName',
  'bankName',
  'bankCode',
  'authorizationId',
  'batchRef',
  'transactionReference',
  'state',
  'tranche',
  'dateCreated',
];

function getArg(flag, fallback = undefined) {
  const idx = process.argv.indexOf(flag);
  if (idx === -1) return fallback;
  return process.argv[idx + 1] ?? fallback;
}

function toInt(value, fallback) {
  const n = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(n) ? n : fallback;
}

function csvEscape(value) {
  if (value === null || value === undefined) return '';
  const s = String(value);
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** payment_cycle on new_payments is already the tranche round (1, 2, 3, …). */
function formatTranche(paymentCycle) {
  if (paymentCycle == null || paymentCycle === '') return '';
  return String(paymentCycle);
}

function rowToArray(row) {
  return [
    row.fullName ?? '',
    row.bankName ?? '',
    row.bankCode ?? '',
    row.authorizationId ?? '',
    row.batchRef ?? '',
    row.transactionReference ?? '',
    row.state ?? '',
    row.tranche ?? '',
    row.dateCreated ?? '',
  ];
}

function buildWhere(statusList, reliefId, schedulerId) {
  const parts = ['DATE(np.createdAt) BETWEEN :fromDate AND :toDate'];
  if (statusList.length) {
    parts.push(`np.status IN (${statusList.map((_, i) => `:st${i}`).join(', ')})`);
  }
  if (reliefId != null) parts.push('np.reliefId = :reliefId');
  if (schedulerId != null) parts.push('np.schedulerId = :schedulerId');
  return parts.join(' AND ');
}

function buildReplacements(fromDate, toDate, statusList, reliefId, schedulerId, lastId, batchSize) {
  const rep = { fromDate, toDate, lastId, batchSize };
  statusList.forEach((s, i) => {
    rep[`st${i}`] = s;
  });
  if (reliefId != null) rep.reliefId = reliefId;
  if (schedulerId != null) rep.schedulerId = schedulerId;
  return rep;
}

async function countRows(fromDate, toDate, statusList, reliefId, schedulerId) {
  const where = buildWhere(statusList, reliefId, schedulerId);
  const [row] = await sequelize.query(
    `
    SELECT
      COUNT(*) AS cnt,
      MIN(np.createdAt) AS earliest,
      MAX(np.createdAt) AS latest
    FROM new_payments np
    WHERE ${where}
    `,
    {
      replacements: buildReplacements(fromDate, toDate, statusList, reliefId, schedulerId, 0, 1),
      type: QueryTypes.SELECT,
    }
  );
  return row;
}

async function fetchBatch(fromDate, toDate, statusList, reliefId, schedulerId, lastId, batchSize) {
  const where = buildWhere(statusList, reliefId, schedulerId);
  return sequelize.query(
    `
    SELECT
      np.id AS paymentId,
      rb.fullName,
      rb.bankName,
      rb.bankCode,
      np.authorizationId,
      np.batchRef,
      np.paymentIdentifier AS transactionReference,
      rb.stateOfResidence AS state,
      np.payment_cycle AS paymentCycle,
      DATE_FORMAT(np.createdAt, '%Y-%m-%d %H:%i:%s') AS dateCreated
    FROM new_payments np
    LEFT JOIN real_beneficiaries rb ON rb.id = np.realBeneficiaryId
    WHERE ${where}
      AND np.id > :lastId
    ORDER BY np.id
    LIMIT :batchSize
    `,
    {
      replacements: buildReplacements(fromDate, toDate, statusList, reliefId, schedulerId, lastId, batchSize),
      type: QueryTypes.SELECT,
    }
  );
}

async function exportCsv(outPath, ctx) {
  const stream = fs.createWriteStream(outPath, { encoding: 'utf8' });
  stream.write(`${HEADERS.map(csvEscape).join(',')}\r\n`);

  let lastId = 0;
  let exported = 0;
  const started = Date.now();

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const rows = await fetchBatch(
      ctx.fromDate,
      ctx.toDate,
      ctx.statusList,
      ctx.reliefId,
      ctx.schedulerId,
      lastId,
      ctx.batchSize
    );
    if (!rows.length) break;

    for (const row of rows) {
      row.tranche = formatTranche(row.paymentCycle);
      stream.write(`${rowToArray(row).map(csvEscape).join(',')}\r\n`);
      exported += 1;
    }

    lastId = rows[rows.length - 1].paymentId;
    if (exported % 50000 === 0 || rows.length < ctx.batchSize) {
      const sec = ((Date.now() - started) / 1000).toFixed(1);
      // eslint-disable-next-line no-console
      console.log(`[export] ${exported.toLocaleString()} rows (${sec}s), lastPaymentId=${lastId}`);
    }
    if (rows.length < ctx.batchSize) break;
  }

  await new Promise((resolve, reject) => {
    stream.end(() => resolve());
    stream.on('error', reject);
  });
  return exported;
}

async function exportXlsx(outPath, ctx) {
  const dir = path.dirname(outPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
    filename: outPath,
    useStyles: false,
    useSharedStrings: false,
  });
  const sheet = workbook.addWorksheet('new_payments');
  sheet.addRow(HEADERS).commit();

  let lastId = 0;
  let exported = 0;
  const started = Date.now();

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const rows = await fetchBatch(
      ctx.fromDate,
      ctx.toDate,
      ctx.statusList,
      ctx.reliefId,
      ctx.schedulerId,
      lastId,
      ctx.batchSize
    );
    if (!rows.length) break;

    for (const row of rows) {
      row.tranche = formatTranche(row.paymentCycle);
      sheet.addRow(rowToArray(row)).commit();
      exported += 1;
    }

    lastId = rows[rows.length - 1].paymentId;
    if (exported % 50000 === 0 || rows.length < ctx.batchSize) {
      const sec = ((Date.now() - started) / 1000).toFixed(1);
      // eslint-disable-next-line no-console
      console.log(`[export] ${exported.toLocaleString()} rows (${sec}s), lastPaymentId=${lastId}`);
    }
    if (rows.length < ctx.batchSize) break;
  }

  sheet.commit();
  await workbook.commit();
  return exported;
}

async function main() {
  const fromDate = getArg('--from');
  const toDate = getArg('--to');
  if (!fromDate || !toDate) {
    throw new Error('Required: --from YYYY-MM-DD --to YYYY-MM-DD');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
    throw new Error('Dates must be YYYY-MM-DD');
  }

  const format = String(getArg('--format', 'csv')).toLowerCase();
  const batchSize = toInt(getArg('--batchSize', '10000'), 10000);
  const statusRaw = getArg('--status', '');
  const statusList = statusRaw
    ? statusRaw.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
    : [];
  const reliefId = getArg('--reliefId') != null ? toInt(getArg('--reliefId'), null) : null;
  const schedulerId = getArg('--schedulerId') != null ? toInt(getArg('--schedulerId'), null) : null;

  const ext = format === 'xlsx' ? 'xlsx' : 'csv';
  const defaultOut = path.join(
    process.cwd(),
    'exports',
    `remita-payments-${fromDate}-to-${toDate}.${ext}`
  );
  const outPath = path.resolve(getArg('--out', defaultOut));

  sequelize.options.logging = false;
  await sequelize.authenticate();

  const summary = await countRows(fromDate, toDate, statusList, reliefId, schedulerId);
  const total = Number(summary?.cnt ?? 0);

  // eslint-disable-next-line no-console
  console.log('[export] new_payments date range export');
  // eslint-disable-next-line no-console
  console.log(
    `[export] from=${fromDate} to=${toDate} total=${total.toLocaleString()} earliest=${summary?.earliest ?? 'n/a'} latest=${summary?.latest ?? 'n/a'}`
  );
  if (statusList.length) {
    // eslint-disable-next-line no-console
    console.log(`[export] status filter: ${statusList.join(', ')}`);
  }
  if (reliefId != null) {
    // eslint-disable-next-line no-console
    console.log(`[export] reliefId=${reliefId}`);
  }
  if (schedulerId != null) {
    // eslint-disable-next-line no-console
    console.log(`[export] schedulerId=${schedulerId}`);
  }
  // eslint-disable-next-line no-console
  console.log(`[export] format=${format} output=${outPath}`);

  if (!total) {
    // eslint-disable-next-line no-console
    console.warn('[export] No rows for this range/filters.');
    await sequelize.close();
    return;
  }

  if (total > 1048575 && format === 'xlsx') {
    throw new Error(`Row count ${total} exceeds Excel limit. Use --format csv.`);
  }

  const ctx = { fromDate, toDate, statusList, reliefId, schedulerId, batchSize };
  const started = Date.now();
  const exported =
    format === 'xlsx' ? await exportXlsx(outPath, ctx) : await exportCsv(outPath, ctx);

  const sec = ((Date.now() - started) / 1000).toFixed(1);
  // eslint-disable-next-line no-console
  console.log(`[export] DONE exported=${exported.toLocaleString()} in ${sec}s`);
  // eslint-disable-next-line no-console
  console.log(`[export] File: ${outPath}`);

  await sequelize.close();
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exitCode = 1;
});
