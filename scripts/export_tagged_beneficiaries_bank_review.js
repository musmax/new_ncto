/**
 * Export real_beneficiaries by tag for client bank-code review (large datasets).
 *
 * Usage:
 *   node scripts/export_tagged_beneficiaries_bank_review.js
 *   node scripts/export_tagged_beneficiaries_bank_review.js --tag "about-to-be-paid"
 *   node scripts/export_tagged_beneficiaries_bank_review.js --tag "about-to-be-paid" --out "./exports/about-to-be-paid-bank-review.xlsx"
 *   node scripts/export_tagged_beneficiaries_bank_review.js --format csv --out "./exports/about-to-be-paid.csv"
 *
 * Options:
 *   --tag              Tag filter (default: about-to-be-paid)
 *   --out              Output file path (default: ./exports/<tag>-bank-review-<timestamp>.xlsx)
 *   --format           xlsx | csv (default: xlsx)
 *   --batchSize        Rows per DB fetch (default: 10000)
 *   --withExpectedCode Add expectedRemitaCode + codeMatches from bankName (default: true)
 *   --noExpectedCode   Same as --withExpectedCode false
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
const { getRemitaCodeForBankName } = require('../src/utils/remitaBankCodeResolver');

function getArg(flag, fallback = undefined) {
  const idx = process.argv.indexOf(flag);
  if (idx === -1) return fallback;
  return process.argv[idx + 1] ?? fallback;
}

function hasFlag(flag) {
  return process.argv.includes(flag);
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

function normalizeCode(v) {
  if (v == null || v === '') return '';
  return String(v).trim();
}

function buildRow(row, withExpectedCode) {
  const bankCode = normalizeCode(row.bankCode);
  const expected = withExpectedCode ? getRemitaCodeForBankName(row.bankName) : null;
  const expectedNorm = normalizeCode(expected);
  const base = [
    row.id,
    row.fullName ?? '',
    row.bankName ?? '',
    bankCode,
    row.state ?? '',
    row.accountNo ?? '',
    row.telephoneNo ?? '',
  ];
  if (!withExpectedCode) return base;
  const matches =
    !bankCode && !expectedNorm
      ? ''
      : bankCode === expectedNorm
        ? 'YES'
        : expectedNorm
          ? 'NO'
          : 'UNKNOWN_BANK';
  return [...base, expectedNorm, matches];
}

const BASE_HEADERS = [
  'id',
  'fullName',
  'bankName',
  'bankCode',
  'state',
  'accountNo',
  'telephoneNo',
];

async function fetchBatch(tag, lastId, batchSize) {
  return sequelize.query(
    `
    SELECT
      id,
      fullName,
      bankName,
      bankCode,
      stateOfResidence AS state,
      accountNo,
      telephoneNo
    FROM real_beneficiaries
    WHERE tag = :tag
      AND id > :lastId
    ORDER BY id
    LIMIT :batchSize
    `,
    {
      replacements: { tag, lastId, batchSize },
      type: QueryTypes.SELECT,
    }
  );
}

async function exportCsv(outPath, tag, batchSize, withExpectedCode) {
  const headers = withExpectedCode
    ? [...BASE_HEADERS, 'expectedRemitaCode', 'codeMatches']
    : BASE_HEADERS;

  const stream = fs.createWriteStream(outPath, { encoding: 'utf8' });
  stream.write(`${headers.map(csvEscape).join(',')}\r\n`);

  let lastId = 0;
  let exported = 0;
  const started = Date.now();

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const rows = await fetchBatch(tag, lastId, batchSize);
    if (!rows.length) break;

    for (const row of rows) {
      const line = buildRow(row, withExpectedCode).map(csvEscape).join(',');
      stream.write(`${line}\r\n`);
      exported += 1;
    }

    lastId = rows[rows.length - 1].id;
    if (exported % 50000 === 0 || rows.length < batchSize) {
      const sec = ((Date.now() - started) / 1000).toFixed(1);
      // eslint-disable-next-line no-console
      console.log(`[export] ${exported.toLocaleString()} rows written (${sec}s), lastId=${lastId}`);
    }
    if (rows.length < batchSize) break;
  }

  await new Promise((resolve, reject) => {
    stream.end(() => resolve());
    stream.on('error', reject);
  });

  return exported;
}

async function exportXlsx(outPath, tag, batchSize, withExpectedCode) {
  const headers = withExpectedCode
    ? [...BASE_HEADERS, 'expectedRemitaCode', 'codeMatches']
    : BASE_HEADERS;

  const dir = path.dirname(outPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
    filename: outPath,
    useStyles: false,
    useSharedStrings: false,
  });
  const sheet = workbook.addWorksheet('bank_review');
  sheet.addRow(headers).commit();

  let lastId = 0;
  let exported = 0;
  const started = Date.now();

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const rows = await fetchBatch(tag, lastId, batchSize);
    if (!rows.length) break;

    for (const row of rows) {
      sheet.addRow(buildRow(row, withExpectedCode)).commit();
      exported += 1;
    }

    lastId = rows[rows.length - 1].id;
    if (exported % 50000 === 0 || rows.length < batchSize) {
      const sec = ((Date.now() - started) / 1000).toFixed(1);
      // eslint-disable-next-line no-console
      console.log(`[export] ${exported.toLocaleString()} rows written (${sec}s), lastId=${lastId}`);
    }
    if (rows.length < batchSize) break;
  }

  sheet.commit();
  await workbook.commit();
  return exported;
}

async function main() {
  const tag = String(getArg('--tag', 'about-to-be-paid')).trim();
  const format = String(getArg('--format', 'xlsx')).toLowerCase();
  const batchSize = toInt(getArg('--batchSize', '10000'), 10000);
  const withExpectedCode = hasFlag('--noExpectedCode') ? false : getArg('--withExpectedCode', 'true') !== 'false';

  if (!tag) throw new Error('--tag is required');

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const safeTag = tag.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 80);
  const defaultExt = format === 'csv' ? 'csv' : 'xlsx';
  const defaultOut = path.join(
    process.cwd(),
    'exports',
    `${safeTag}-bank-review-${stamp}.${defaultExt}`
  );
  const outPath = path.resolve(getArg('--out', defaultOut));

  sequelize.options.logging = false;
  await sequelize.authenticate();

  const [countRow] = await sequelize.query(
    `SELECT COUNT(*) AS cnt FROM real_beneficiaries WHERE tag = :tag`,
    { replacements: { tag }, type: QueryTypes.SELECT }
  );
  const total = Number(countRow?.cnt ?? 0);

  // eslint-disable-next-line no-console
  console.log(`[export] tag="${tag}" totalRows=${total.toLocaleString()} format=${format} batchSize=${batchSize}`);
  // eslint-disable-next-line no-console
  console.log(`[export] withExpectedCode=${withExpectedCode} output=${outPath}`);

  if (!total) {
    // eslint-disable-next-line no-console
    console.warn('[export] No rows found for this tag.');
    await sequelize.close();
    return;
  }

  if (total > 1048575 && format === 'xlsx') {
    throw new Error(
      `Row count ${total} exceeds Excel limit (1,048,576). Use --format csv or split by state.`
    );
  }

  const started = Date.now();
  const exported =
    format === 'csv'
      ? await exportCsv(outPath, tag, batchSize, withExpectedCode)
      : await exportXlsx(outPath, tag, batchSize, withExpectedCode);

  let summary = null;
  if (exported > 0) {
    [summary] = await sequelize.query(
      `
      SELECT
        SUM(CASE WHEN bankCode IS NULL OR TRIM(bankCode) = '' THEN 1 ELSE 0 END) AS missingBankCode,
        SUM(CASE WHEN bankName IS NULL OR TRIM(bankName) = '' THEN 1 ELSE 0 END) AS missingBankName
      FROM real_beneficiaries
      WHERE tag = :tag
      `,
      { replacements: { tag }, type: QueryTypes.SELECT }
    );
  }

  const sec = ((Date.now() - started) / 1000).toFixed(1);
  // eslint-disable-next-line no-console
  console.log(`[export] DONE exported=${exported.toLocaleString()} in ${sec}s`);
  // eslint-disable-next-line no-console
  console.log(`[export] File: ${outPath}`);
  if (summary) {
    // eslint-disable-next-line no-console
    console.log(
      `[export] Summary: missingBankCode=${Number(summary.missingBankCode || 0).toLocaleString()} missingBankName=${Number(summary.missingBankName || 0).toLocaleString()}`
    );
    // eslint-disable-next-line no-console
    console.log(
      '[export] Filter Excel column codeMatches=NO for rows client must fix before repush.'
    );
  }

  await sequelize.close();
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exitCode = 1;
});
