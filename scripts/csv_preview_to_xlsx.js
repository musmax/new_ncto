const fs = require('fs');
const path = require('path');
const readline = require('readline');
const ExcelJS = require('exceljs');
const { parse } = require('csv-parse/sync');

async function main() {
  const inputPath = process.argv[2];
  const outputPath = process.argv[3];
  const maxRows = Number(process.argv[4] || 5000); // excludes header

  if (!inputPath || !outputPath) {
    throw new Error('Usage: node scripts/csv_preview_to_xlsx.js <input.csv> <output.xlsx> [maxRows]');
  }

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('preview');

  const rl = readline.createInterface({
    input: fs.createReadStream(inputPath, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });

  let lineNo = 0;
  let written = 0;
  let header = null;

  for await (const line of rl) {
    if (!line) continue;
    lineNo += 1;

    // Parse a single CSV record robustly (handles quotes/commas)
    const [record] = parse(line, { relax_quotes: true, relax_column_count: true });
    if (!record) continue;

    if (lineNo === 1) {
      header = record;
      sheet.addRow(header);
      continue;
    }

    if (!header) continue;

    sheet.addRow(record);
    written += 1;

    if (written >= maxRows) break;
  }

  // Make header bold and freeze it
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];

  // Auto-size columns (limited)
  const maxWidth = 40;
  sheet.columns.forEach((col) => {
    let width = 10;
    col.eachCell({ includeEmpty: false }, (cell) => {
      const v = cell.value == null ? '' : String(cell.value);
      width = Math.max(width, Math.min(maxWidth, v.length + 2));
    });
    col.width = width;
  });

  await workbook.xlsx.writeFile(outputPath);
  // eslint-disable-next-line no-console
  console.log(`Wrote ${written} row(s) to ${outputPath}`);
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exitCode = 1;
});

