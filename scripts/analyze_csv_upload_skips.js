/**
 * Scan an approved-payment CSV/Excel and report why rows would be skipped (no DB writes).
 * Much faster than re-running the full tag upload import.
 *
 * Usage:
 *   node scripts/analyze_csv_upload_skips.js new_approved_beneficiaries14062026.csv
 *
 * Optional:
 *   --skipReport=path/to/all_skipped_rows.csv
 *   --summaryReport=path/to/skip_summary.csv
 *
 * Defaults (next to the input file):
 *   <basename>_skipped_rows.csv
 *   <basename>_skip_summary.csv
 */

const path = require('path');
const { performance } = require('perf_hooks');
const { scanApprovedPaymentSkips } = require('../src/services/approvedPaymentUpload.service');

function parseArg(prefix) {
  const hit = process.argv.find((a) => a.startsWith(`${prefix}=`));
  return hit ? String(hit).split('=').slice(1).join('=').trim() : null;
}

async function main() {
  const fileArg = process.argv.find((a) => /\.(csv|xlsx|xls)$/i.test(a));
  const filePath = fileArg ? path.resolve(process.cwd(), fileArg) : null;

  if (!filePath) {
    console.error('CSV/Excel path required');
    process.exit(1);
  }

  const base = path.basename(filePath, path.extname(filePath));
  const dir = path.dirname(filePath);
  const skipReportPath =
    parseArg('--skipReport') || path.join(dir, `${base}_skipped_rows.csv`);
  const skipSummaryReportPath =
    parseArg('--summaryReport') || path.join(dir, `${base}_skip_summary.csv`);

  const ext = path.extname(filePath).toLowerCase();
  const fileType =
    ext === '.csv'
      ? 'text/csv'
      : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  console.log(`[${new Date().toISOString()}] Analyzing skip reasons (read-only)`);
  console.log(`  file:           ${filePath}`);
  console.log(`  skip report:    ${skipReportPath}`);
  console.log(`  summary report: ${skipSummaryReportPath}`);

  const started = performance.now();

  const result = await scanApprovedPaymentSkips({
    filePath,
    fileType,
    skipReportPath,
    skipSummaryReportPath,
    onProgress: async (p) => {
      if (p.phase === 'counting') {
        console.log('[progress] Counting rows…');
        return;
      }
      console.log(
        `[progress] read ${Number(p.totalRead).toLocaleString()} · eligible ${Number(p.totalEligible).toLocaleString()} · unknown tranche ${Number(p.totalSkippedUnknownTranche).toLocaleString()}`
      );
    },
  });

  const elapsedSec = ((performance.now() - started) / 1000).toFixed(1);

  console.log('\nDONE.');
  console.log(`Elapsed: ${elapsedSec}s`);
  console.log(`Rows read:                 ${Number(result.totalRead).toLocaleString()}`);
  console.log(`Would import (eligible):   ${Number(result.totalEligible).toLocaleString()}`);
  console.log(`Skipped no bank/account:   ${Number(result.totalSkippedNoBankOrAccount).toLocaleString()}`);
  console.log(`Skipped unknown tranche:   ${Number(result.totalSkippedUnknownTranche).toLocaleString()}`);
  console.log(`Skip rows written:         ${Number(result.skipReportRows).toLocaleString()}`);
  console.log(`Summary buckets:           ${Number(result.skipSummaryBuckets.length).toLocaleString()}`);
  console.log(`\nOpen summary first: ${result.skipSummaryReportPath}`);
  console.log(`Full skipped list:  ${result.skipReportPath}`);

  if (result.skipSummaryBuckets.length) {
    console.log('\nTop skip reasons:');
    for (const b of result.skipSummaryBuckets.slice(0, 15)) {
      console.log(
        `  ${Number(b.count).toLocaleString()} × [${b.skipReason}] ${String(b.categoryKey).slice(0, 120)}`
      );
    }
  }
}

main().catch((err) => {
  console.error('FATAL:', err.message || err);
  process.exit(1);
});
