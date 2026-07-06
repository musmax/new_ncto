/**
 * Repair broken accountName rows in pending_deffient_states.csv (split lines / bad quotes).
 * Usage: node scripts/repair_pending_deffient_states_csv.js [input.csv] [output.csv]
 */
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const INPUT = path.resolve(process.argv[2] || 'pending_deffient_states.csv');
const OUTPUT = path.resolve(process.argv[3] || INPUT);
const BACKUP = `${INPUT}.bak`;

const PENDING_CSV_LINE =
  /^(\d+),([A-Za-z]+),(\d+),(\d+),(\d+),(\d+),(\d+),(.+)$/;

const cleanAccountName = (raw) =>
  String(raw || '')
    .replace(/""/g, ' ')
    .replace(/["']/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const parseMergedLine = (merged) => {
  const trimmed = merged.trim();
  const m = trimmed.match(PENDING_CSV_LINE);
  if (!m) return null;
  const accountName = cleanAccountName(m[8]);
  if (!accountName) return null;
  return {
    realBeneficiaryId: m[1],
    stateOfResidence: m[2],
    stateId: m[3],
    paymentCycle: m[4],
    schedulerId: m[5],
    bankCode: m[6],
    accountNo: m[7],
    accountName,
  };
};

const formatRow = (row) =>
  [
    row.realBeneficiaryId,
    row.stateOfResidence,
    row.stateId,
    row.paymentCycle,
    row.schedulerId,
    row.bankCode,
    row.accountNo,
    `"${row.accountName.replace(/"/g, '')}"`,
  ].join(',');

const isHeader = (line) => /^realBeneficiaryId/i.test(line.trim());

const looksLikeNewRecord = (line) => /^\d+,/.test(line.trim());

async function repair() {
  if (!fs.existsSync(INPUT)) {
    console.error('Input not found:', INPUT);
    process.exit(1);
  }

  const rl = readline.createInterface({
    input: fs.createReadStream(INPUT, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });

  const outRows = [];
  const issues = [];
  let buffer = '';
  let lineNo = 0;
  let mergedCount = 0;

  for await (const line of rl) {
    lineNo += 1;
    const trimmed = line.trim();

    if (lineNo === 1 && isHeader(trimmed)) {
      outRows.push(trimmed);
      continue;
    }

    if (!trimmed) {
      if (buffer) buffer += ' ';
      continue;
    }

    if (!buffer) {
      if (looksLikeNewRecord(trimmed)) {
        buffer = trimmed;
      } else {
        issues.push({ lineNo, type: 'orphan_no_buffer', text: trimmed.slice(0, 80) });
      }
      continue;
    }

    if (looksLikeNewRecord(trimmed)) {
      const row = parseMergedLine(buffer);
      if (row) {
        outRows.push(formatRow(row));
      } else {
        issues.push({ lineNo: lineNo - 1, type: 'unparsed_buffer', text: buffer.slice(0, 120) });
      }
      buffer = trimmed;
    } else {
      buffer += ` ${trimmed}`;
      mergedCount += 1;
    }
  }

  if (buffer) {
    const row = parseMergedLine(buffer);
    if (row) outRows.push(formatRow(row));
    else issues.push({ lineNo, type: 'unparsed_tail', text: buffer.slice(0, 120) });
  }

  if (OUTPUT === INPUT && !fs.existsSync(BACKUP)) {
    fs.copyFileSync(INPUT, BACKUP);
    console.log('Backup:', BACKUP);
  }

  fs.writeFileSync(OUTPUT, `${outRows.join('\n')}\n`, 'utf8');

  const counts = {};
  for (let i = 1; i < outRows.length; i += 1) {
    const row = parseMergedLine(outRows[i]);
    if (!row) continue;
    const key = `${row.stateOfResidence}|${row.schedulerId}`;
    counts[key] = (counts[key] || 0) + 1;
  }

  console.log('Repaired rows written:', outRows.length - 1);
  console.log('Continuation lines merged:', mergedCount);
  console.log('Unresolved issues:', issues.length);
  if (issues.length) console.log(JSON.stringify(issues, null, 2));
  console.log('Counts by state|schedulerId:');
  Object.entries(counts)
    .sort()
    .forEach(([k, n]) => console.log(`  ${k}: ${n}`));

  if (issues.length) process.exit(1);
}

repair().catch((e) => {
  console.error(e);
  process.exit(1);
});
