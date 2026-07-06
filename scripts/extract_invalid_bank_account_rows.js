const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const fs = require('fs');
const { parse } = require('csv-parse');

function normalizeString(value) {
  const s = value == null ? '' : String(value).trim();
  return s.length ? s : null;
}

function normalizeBankName(value) {
  // same logic used in sync script
  return normalizeString(value)?.replace(/"/g, '') || null;
}

function normalizeAccountNo(value) {
  // same logic used in sync script: digits-only, must be non-empty
  const raw = normalizeString(value);
  const digits = raw ? raw.replace(/[^\d]/g, '') : null;
  return digits && digits.length ? digits : null;
}

function normalizeHeaderKey(key) {
  // Helps with encoding/BOM/odd characters: "﻿AccountNumber" -> "accountnumber"
  const s = key == null ? '' : String(key);
  return s
    .replace(/^\uFEFF/, '') // BOM if present
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function pickField(record, candidates) {
  if (!record || typeof record !== 'object') return undefined;
  for (const c of candidates) {
    if (record[c] != null) return record[c];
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

function csvEscape(value) {
  const s = value == null ? '' : String(value);
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

async function main() {
  const inputArg = process.argv.find((a) => a.toLowerCase().endsWith('.csv'));
  const inputPath = inputArg ? path.resolve(process.cwd(), inputArg) : null;

  const outArg = process.argv.find((a) => /^--out=/.test(a));
  const outPath = outArg
    ? path.resolve(process.cwd(), String(outArg).split('=')[1])
    : path.resolve(process.cwd(), 'invalid_rows.csv');

  if (!inputPath || !fs.existsSync(inputPath)) {
    console.error('Input CSV file not found.');
    process.exit(1);
  }

  console.log(`[${new Date().toISOString()}] Scanning invalid rows: ${inputPath}`);
  console.log(`[SYSTEM] Output will be written to: ${outPath}`);

  const parser = fs.createReadStream(inputPath).pipe(
    // approved_for_payment.csv contains quoted fields and embedded commas.
    // Using quote:null can shift columns and make valid rows look "invalid".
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

  const out = fs.createWriteStream(outPath, { encoding: 'utf8' });
  const outputHeaders = [
    'reason',
    'nidhh',
    'AccountNumber_raw',
    'AccountNumber_digits',
    'BankName_raw',
    'detectedAccountNumberHeader',
    'detectedBankNameHeader',
    // helpful context columns commonly present
    'Name',
    'State',
    'LGA',
    'Ward',
    'Community',
    'TelephoneNo',
    'LegacyId',
    'TrancheStatus',
  ];
  out.write(outputHeaders.map(csvEscape).join(',') + '\n');

  let totalRead = 0;
  let totalInvalid = 0;
  let totalMissingBankName = 0;
  let totalMissingAccountNo = 0;
  let totalAccountNoNoDigits = 0;

  for await (const record of parser) {
    totalRead++;
    if (totalRead % 100000 === 0) console.log(`Reading row ${totalRead.toLocaleString()}...`);

    // Attempt both exact and normalized header matches (for encoding issues)
    const bankNameRaw = pickField(record, ['BankName', 'BANK', 'bankName', 'bank_name']);
    const accountNoRaw = pickField(record, ['AccountNumber', 'ACCOUNT', 'accountNo', 'account_no', 'acct', 'acctno']);
    const nidhh = pickField(record, ['nidhh', 'NIDHH', 'NidHh']);

    // for proof/debug: which column name actually existed in the file?
    const detectedBankNameHeader =
      bankNameRaw != null ? Object.keys(record).find((k) => record[k] === bankNameRaw) || '' : '';
    const detectedAccountNumberHeader =
      accountNoRaw != null ? Object.keys(record).find((k) => record[k] === accountNoRaw) || '' : '';

    const bankName = normalizeBankName(bankNameRaw);
    const accountNoDigits = normalizeAccountNo(accountNoRaw);

    let reason = null;
    if (!bankName) {
      totalMissingBankName++;
      reason = 'Missing/blank BankName';
    }
    if (!normalizeString(accountNoRaw)) {
      totalMissingAccountNo++;
      reason = reason ? `${reason}; Missing/blank AccountNumber` : 'Missing/blank AccountNumber';
    } else if (!accountNoDigits) {
      totalAccountNoNoDigits++;
      reason = reason ? `${reason}; AccountNumber has no digits` : 'AccountNumber has no digits';
    }

    if (!bankName || !accountNoDigits) {
      totalInvalid++;
      const row = {
        reason: reason || 'Missing key fields',
        nidhh: nidhh ?? '',
        AccountNumber_raw: accountNoRaw ?? '',
        AccountNumber_digits: accountNoDigits ?? '',
        BankName_raw: bankNameRaw ?? '',
        detectedAccountNumberHeader,
        detectedBankNameHeader,
        Name: record.Name ?? record.fullName ?? '',
        State: record.State ?? '',
        LGA: record.LGA ?? '',
        Ward: record.Ward ?? '',
        Community: record.Community ?? record.COMMUNITY ?? '',
        TelephoneNo: record.TelephoneNo ?? record.PhoneNumber ?? '',
        LegacyId: record.LegacyId ?? record.legacyId ?? record.LEGACY_ID ?? '',
        TrancheStatus: record.TrancheStatus ?? '',
      };
      out.write(outputHeaders.map((h) => csvEscape(row[h])).join(',') + '\n');
    }
  }

  out.end();
  await new Promise((resolve) => out.on('finish', resolve));

  console.log('\nCOMPLETED.');
  console.log(`Total read (parsed rows): ${totalRead.toLocaleString()}`);
  console.log(`Invalid (missing bankName or accountNo): ${totalInvalid.toLocaleString()}`);
  console.log(`- Missing/blank BankName: ${totalMissingBankName.toLocaleString()}`);
  console.log(`- Missing/blank AccountNumber: ${totalMissingAccountNo.toLocaleString()}`);
  console.log(`- AccountNumber has no digits: ${totalAccountNoNoDigits.toLocaleString()}`);
  console.log(`Output CSV: ${outPath}`);
}

main().catch((err) => {
  console.error('FATAL ERROR:', err);
  process.exit(1);
});

