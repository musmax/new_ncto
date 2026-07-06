const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { parse } = require('csv-parse/sync');
const httpStatus = require('http-status');
const ApiError = require('../utils/ApiError');
const logger = require('../config/logger');

const DEFAULT_CSV_FILENAME = 'pending_deffient_states.csv';

/** Lines that are not full beneficiary rows (broken export fragments). */
const PENDING_CSV_LINE =
  /^(\d+),([A-Za-z]+),(\d+),(\d+),(\d+),(\d+),(\d+),(.+)$/;

const normalizeState = (s) => String(s || '').trim().toUpperCase();

const cleanAccountName = (raw) =>
  String(raw || '')
    .replace(/""/g, ' ')
    .replace(/["']/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Parse one CSV line. Full-file csv-parse fails on a few bad quote rows (~line 24122+).
 * Per-line parse + regex fallback skips orphans like `ABDULWAHAB """"`.
 */
const parsePendingCsvLine = (line, lineNo = 0) => {
  const trimmed = String(line || '').trim();
  if (!trimmed || /^realBeneficiaryId/i.test(trimmed)) return null;

  let fields = null;

  try {
    const records = parse(trimmed, {
      relax_quotes: true,
      relax_column_count: true,
      skip_empty_lines: true,
      trim: true,
    });
    const rec = records && records[0];
    if (rec && rec.length >= 8 && /^\d+$/.test(String(rec[0]).trim())) {
      fields = {
        realBeneficiaryId: String(rec[0]).trim(),
        stateOfResidence: String(rec[1]).trim(),
        stateId: String(rec[2]).trim(),
        paymentCycle: String(rec[3]).trim(),
        schedulerId: String(rec[4]).trim(),
        bankCode: String(rec[5]).trim(),
        accountNo: String(rec[6]).trim(),
        accountName: cleanAccountName(rec.slice(7).join(',')),
      };
    }
  } catch (_) {
    /* try regex below */
  }

  if (!fields) {
    const m = trimmed.match(PENDING_CSV_LINE);
    if (!m) {
      if (trimmed.length > 0) {
        logger.warn(`[csv-pending] skip unparseable line ${lineNo}: ${trimmed.slice(0, 120)}`);
      }
      return null;
    }
    fields = {
      realBeneficiaryId: m[1],
      stateOfResidence: m[2],
      stateId: m[3],
      paymentCycle: m[4],
      schedulerId: m[5],
      bankCode: m[6],
      accountNo: m[7],
      accountName: cleanAccountName(m[8]),
    };
  }

  if (!fields.accountName) {
    logger.warn(`[csv-pending] skip line ${lineNo}: empty accountName id=${fields.realBeneficiaryId}`);
    return null;
  }

  return fields;
};

/**
 * Resolve CSV path (absolute, or relative to process.cwd()).
 * @param {string} [explicitPath]
 */
const resolveCsvPath = (explicitPath) => {
  const p = explicitPath
    ? path.isAbsolute(explicitPath)
      ? explicitPath
      : path.join(process.cwd(), explicitPath)
    : path.join(process.cwd(), DEFAULT_CSV_FILENAME);

  if (!fs.existsSync(p)) {
    throw new ApiError(
      httpStatus.NOT_FOUND,
      `CSV file not found: ${p}. Place ${DEFAULT_CSV_FILENAME} in the app working directory or pass csvPath.`
    );
  }
  return p;
};

const rowMatches = (row, { schedulerId, state, paymentCycle }) => {
  if (Number(row.schedulerId) !== Number(schedulerId)) return false;
  if (normalizeState(row.stateOfResidence) !== normalizeState(state)) return false;
  if (paymentCycle != null && Number(row.paymentCycle) !== Number(paymentCycle)) return false;
  const id = Number(row.realBeneficiaryId);
  if (!Number.isFinite(id) || id <= 0) return false;
  if (!String(row.accountNo || '').trim()) return false;
  if (!String(row.accountName || '').trim()) return false;
  if (!String(row.bankCode || '').trim()) return false;
  return true;
};

/**
 * Stream CSV rows matching scheduler + state (+ optional payment cycle).
 * @param {string} csvPath
 * @param {{ schedulerId: number, state: string, paymentCycle?: number }} filters
 */
const looksLikeNewRecord = (line) => /^\d+,/.test(String(line || '').trim());

/**
 * Stream all valid rows from CSV (with line-merge for split account names).
 */
async function* streamAllCsvRows(csvPath) {
  const rl = readline.createInterface({
    input: fs.createReadStream(csvPath, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });

  let buffer = '';
  let lineNo = 0;

  for await (const line of rl) {
    lineNo += 1;
    const trimmed = line.trim();

    if (!trimmed) {
      if (buffer) buffer += ' ';
      continue;
    }

    if (/^realBeneficiaryId/i.test(trimmed)) continue;

    if (!buffer) {
      if (looksLikeNewRecord(trimmed)) buffer = trimmed;
      else logger.warn(`[csv-pending] skip orphan line ${lineNo}: ${trimmed.slice(0, 80)}`);
      continue;
    }

    if (looksLikeNewRecord(trimmed)) {
      const row = parsePendingCsvLine(buffer, lineNo);
      if (row) yield row;
      else logger.warn(`[csv-pending] skip unparseable buffer before line ${lineNo}`);
      buffer = trimmed;
    } else {
      buffer += ` ${trimmed}`;
    }
  }

  if (buffer) {
    const row = parsePendingCsvLine(buffer, lineNo);
    if (row) yield row;
    else logger.warn(`[csv-pending] skip unparseable tail: ${buffer.slice(0, 120)}`);
  }
}

async function* streamMatchingCsvRows(csvPath, filters) {
  for await (const row of streamAllCsvRows(csvPath)) {
    if (rowMatches(row, filters)) yield row;
  }
}

const countMatchingCsvRows = async (csvPath, filters) => {
  let count = 0;
  for await (const _row of streamMatchingCsvRows(csvPath, filters)) {
    count += 1;
  }
  return count;
};

/** Map CSV row to beneficiary shape for bulkPaymentBuilder. */
const csvRowToBeneficiary = (row) => ({
  id: Number(row.realBeneficiaryId),
  bankCode: String(row.bankCode).trim(),
  accountNo: String(row.accountNo).trim(),
  accountName: cleanAccountName(row.accountName),
});

const csvRowStateId = (row) => {
  const n = Number(row.stateId);
  return Number.isFinite(n) ? n : null;
};

module.exports = {
  DEFAULT_CSV_FILENAME,
  normalizeState,
  resolveCsvPath,
  parsePendingCsvLine,
  streamAllCsvRows,
  streamMatchingCsvRows,
  countMatchingCsvRows,
  csvRowToBeneficiary,
  csvRowStateId,
};
