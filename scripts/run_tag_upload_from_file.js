/**
 * Import approved payment CSV/Excel directly (same logic as POST /tag-upload).
 * Use when the file is too large for Multer (500MB HTTP limit).
 *
 * Usage:
 *   node scripts/run_tag_upload_from_file.js new_approved_beneficiaries14062026.csv --reliefId=37 --tag=july-first-batch
 *
 * Optional:
 *   --flushSize=5000 --sqlChunk=1000
 *   --skipReport=path/to/skipped_rows.csv
 *   --summaryReport=path/to/skip_summary.csv
 */

const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { performance } = require('perf_hooks');
const { sequelize } = require('../src/config/database');
const { association } = require('../src/models');
const { processApprovedPaymentFile } = require('../src/services/approvedPaymentUpload.service');
const {
  PENDING_FLUSH_SIZE,
  SQL_UPDATE_CHUNK,
} = require('../src/constants/tagUploadProcessing');

function parseArg(prefix) {
  const hit = process.argv.find((a) => a.startsWith(`${prefix}=`));
  return hit ? String(hit).split('=').slice(1).join('=').trim() : null;
}

function parsePositiveInt(raw, fallback) {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

async function main() {
  const fileArg = process.argv.find((a) => /\.(csv|xlsx|xls)$/i.test(a));
  const filePath = fileArg ? path.resolve(process.cwd(), fileArg) : null;

  const reliefId = parsePositiveInt(parseArg('--reliefId'), 0);
  const tag = parseArg('--tag');
  const pendingFlushSize = parsePositiveInt(parseArg('--flushSize'), PENDING_FLUSH_SIZE);
  const sqlUpdateChunk = parsePositiveInt(parseArg('--sqlChunk'), SQL_UPDATE_CHUNK);
  const skipReportPath = parseArg('--skipReport');
  const skipSummaryReportPath = parseArg('--summaryReport');

  if (!filePath) {
    console.error('CSV/Excel path required (e.g. new_approved_beneficiaries14062026.csv)');
    process.exit(1);
  }
  if (!reliefId) {
    console.error('Invalid --reliefId (e.g. --reliefId=37)');
    process.exit(1);
  }
  if (!tag) {
    console.error('Missing --tag (e.g. --tag=july-first-batch)');
    process.exit(1);
  }

  const ext = path.extname(filePath).toLowerCase();
  const base = path.basename(filePath, path.extname(filePath));
  const dir = path.dirname(filePath);
  const resolvedSkipReport =
    skipReportPath || path.join(dir, `${base}_skipped_rows.csv`);
  const resolvedSkipSummary =
    skipSummaryReportPath || path.join(dir, `${base}_skip_summary.csv`);

  const fileType =
    ext === '.csv'
      ? 'text/csv'
      : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  association();
  sequelize.options.logging = false;
  await sequelize.authenticate();

  console.log(`[${new Date().toISOString()}] CLI tag upload started`);
  console.log(`  file:      ${filePath}`);
  console.log(`  reliefId:  ${reliefId}`);
  console.log(`  tag:       ${tag}`);
  console.log(`  flushSize: ${pendingFlushSize}  sqlChunk: ${sqlUpdateChunk}`);
  console.log(`  skipReport: ${resolvedSkipReport}`);
  console.log(`  summary:    ${resolvedSkipSummary}`);

  const started = performance.now();

  const summary = await processApprovedPaymentFile({
    filePath,
    fileType,
    reliefId,
    tag,
    pendingFlushSize,
    sqlUpdateChunk,
    skipReportPath: resolvedSkipReport,
    skipSummaryReportPath: resolvedSkipSummary,
    onProgress: async (progress) => {
      if (progress.phase === 'counting') {
        console.log('[progress] Counting rows…');
        return;
      }
      const pct = progress.percentage != null ? `${progress.percentage}%` : '—';
      console.log(`[progress] ${pct} · ${progress.message || ''}`);
    },
  });

  const elapsedSec = ((performance.now() - started) / 1000).toFixed(1);

  console.log('\nCOMPLETED.');
  console.log(`Elapsed: ${elapsedSec}s`);
  console.log(`Rows read:                    ${Number(summary.totalRead).toLocaleString()}`);
  console.log(`Distinct applied:             ${Number(summary.cumulativeUniqueProcessed).toLocaleString()}`);
  console.log(`Created beneficiaries:        ${Number(summary.totalCreatedBeneficiaries).toLocaleString()}`);
  console.log(`Inserted intervention links:  ${Number(summary.totalInsertedInterventionLinks).toLocaleString()}`);
  console.log(`Updated paidCycle rows:       ${Number(summary.totalUpdatedRows).toLocaleString()}`);
  console.log(`Tag updated:                  ${Number(summary.totalTagUpdated).toLocaleString()}`);
  console.log(`Skipped (no bank/account):    ${Number(summary.totalSkippedNoBankOrAccount).toLocaleString()}`);
  console.log(`Skipped (unknown tranche):    ${Number(summary.totalSkippedUnknownTranche).toLocaleString()}`);
  if (summary.skipSummaryReportPath) {
    console.log(`Skip summary report:        ${summary.skipSummaryReportPath}`);
  }
  if (summary.skipReportPath) {
    console.log(`Skipped rows report:        ${summary.skipReportPath} (${Number(summary.skipReportRows || 0).toLocaleString()} rows)`);
  }

  await sequelize.close();
}

main().catch((err) => {
  console.error('FATAL:', err.message || err);
  process.exit(1);
});
