const path = require('path');

// FORCE development mode and correct DB name
process.env.NODE_ENV = 'development';
process.env.DB_NAME = 'ncto';

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const fs = require('fs');
const { parse } = require('csv-parse');
const { performance } = require('perf_hooks');

const { sequelize } = require('../src/config/database');
const { association } = require('../src/models');

function normalizeString(value) {
  const s = value == null ? '' : String(value).trim();
  return s.length ? s : null;
}

function normalizeAccountNo(value) {
  const raw = normalizeString(value);
  const digits = raw ? raw.replace(/[^\d]/g, '') : null;
  return digits && digits.length ? digits : null;
}

function normalizeHeaderKey(key) {
  const s = key == null ? '' : String(key);
  return s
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

async function retryDb(label, fn, retries = 3, baseDelayMs = 2000) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (e) {
      console.error(`[${label}] Attempt ${attempt} failed: ${e.message}`);
      if (attempt >= retries) throw e;
      await new Promise((r) => setTimeout(r, baseDelayMs * attempt));
    }
  }
}

async function main() {
  const fileArg = process.argv.find((a) => a.toLowerCase().endsWith('.csv'));
  const file = fileArg ? path.resolve(process.cwd(), fileArg) : null;

  const batchSizeArg = process.argv.find((a) => /^--batchSize=/.test(a));
  const batchSize = batchSizeArg ? Number(String(batchSizeArg).split('=')[1]) : 5000;

  if (!file || !fs.existsSync(file)) {
    console.error('CSV file not found.');
    process.exit(1);
  }
  if (!Number.isFinite(batchSize) || batchSize <= 0) {
    console.error('Invalid batchSize. Use --batchSize=5000');
    process.exit(1);
  }

  association();
  sequelize.options.logging = false;
  await sequelize.authenticate();

  console.log(`[${new Date().toISOString()}] STARTED due-for-payment update: ${file}`);
  console.log(
    '[SYSTEM] Match key: accountNo (digits-only). Action: set real_beneficiaries.isDueForPayment = true.'
  );
  console.log(
    '[SYSTEM] Parser: quoted CSV (same as approved_for_payment fix). Re-run is safe: already-true rows are skipped.'
  );

  const parser = fs.createReadStream(file).pipe(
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

  let totalRead = 0;
  let totalSkippedNoAccount = 0;
  let totalValidAccountNo = 0;
  let totalUniqueAccountNo = 0;
  let totalUpdated = 0;
  let totalBatches = 0;

  let batchSet = new Set();
  const startAll = performance.now();

  const flush = async () => {
    const accountNos = Array.from(batchSet);
    batchSet = new Set();
    if (accountNos.length === 0) return;

    totalBatches++;
    totalUniqueAccountNo += accountNos.length;

    const start = performance.now();
    const [, meta] = await retryDb('Update isDueForPayment', () =>
      sequelize.query(
        `
        UPDATE real_beneficiaries
        SET isDueForPayment = 1, updatedAt = NOW()
        WHERE accountNo IN (:accountNos)
          AND (isDueForPayment IS NULL OR isDueForPayment = 0)
        `,
        { replacements: { accountNos } }
      )
    );

    const affected = Number(meta?.affectedRows ?? meta?.rowCount ?? 0);
    totalUpdated += affected;

    const secs = (performance.now() - start) / 1000;
    const rate = (accountNos.length / Math.max(0.001, secs)).toFixed(0);
    console.log(
      `Batch #${totalBatches} | ${rate} acct/s | uniqueAccts=${accountNos.length.toLocaleString()} | updated=${affected.toLocaleString()} | totalUpdated=${totalUpdated.toLocaleString()}`
    );
  };

  for await (const record of parser) {
    totalRead++;
    if (totalRead % 100000 === 0) console.log(`Reading row ${totalRead.toLocaleString()}...`);

    const accountNo = normalizeAccountNo(
      pickField(record, ['AccountNumber', 'ACCOUNT', 'accountNo', 'account_no', 'acct', 'acctno'])
    );
    if (!accountNo) {
      totalSkippedNoAccount++;
      continue;
    }

    totalValidAccountNo++;
    batchSet.add(accountNo);

    if (batchSet.size >= batchSize) {
      await flush();
    }
  }

  await flush();

  const elapsed = (performance.now() - startAll) / 1000;
  console.log('\nCOMPLETED.');
  console.log(`Total read (parsed rows): ${totalRead.toLocaleString()}`);
  console.log(`Skipped (no usable accountNo after parse): ${totalSkippedNoAccount.toLocaleString()}`);
  console.log(`Rows with valid accountNo: ${totalValidAccountNo.toLocaleString()}`);
  console.log(`Unique accountNos processed (sum of batch uniques): ${totalUniqueAccountNo.toLocaleString()}`);
  console.log(`Batches: ${totalBatches.toLocaleString()} (batchSize=${batchSize.toLocaleString()})`);
  console.log(`Beneficiaries updated to isDueForPayment=true: ${totalUpdated.toLocaleString()}`);
  console.log(`Elapsed: ${elapsed.toFixed(1)}s`);

  await sequelize.close();
}

main().catch((err) => {
  console.error('FATAL ERROR:', err);
  process.exit(1);
});

