/**
 * Split a large tag-upload CSV into smaller chunk files (streaming; low memory).
 *
 * Usage:
 *   node scripts/abridge_tag_upload_csv.js new_approved_beneficiaries_21052026.csv
 *   node scripts/abridge_tag_upload_csv.js input.csv --rows=100000
 *   node scripts/abridge_tag_upload_csv.js input.csv --rows=100000 --out-dir=./chunks
 *
 * Single-file mode (first N rows only):
 *   node scripts/abridge_tag_upload_csv.js input.csv --single --rows=200000 --out=output.csv
 */

const fs = require('fs');
const path = require('path');
const readline = require('readline');

function parseArg(prefix) {
  const hit = process.argv.find((a) => a.startsWith(`${prefix}=`));
  return hit ? String(hit).split('=').slice(1).join('=').trim() : null;
}

function hasFlag(flag) {
  return process.argv.includes(flag);
}

function chunkFilePath(outDir, baseName, partNo, rowsPerChunk) {
  const padded = String(partNo).padStart(2, '0');
  return path.join(outDir, `${baseName}_part${padded}_${rowsPerChunk}.csv`);
}

function defaultOutDir(inputPath) {
  return path.dirname(inputPath);
}

function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function closeStream(stream) {
  return new Promise((resolve, reject) => {
    stream.end(() => resolve());
    stream.on('error', reject);
  });
}

async function splitCsv(inputPath, { rowsPerChunk, outDir }) {
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Input file not found: ${inputPath}`);
  }

  const inputStat = fs.statSync(inputPath);
  const baseName = path.basename(inputPath, path.extname(inputPath));

  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  const rl = readline.createInterface({
    input: fs.createReadStream(inputPath),
    crlfDelay: Infinity,
  });

  let lineNo = 0;
  let totalDataRows = 0;
  let chunkDataRows = 0;
  let partNo = 0;
  let header = null;
  let out = null;
  const parts = [];

  const openNextPart = () => {
    partNo += 1;
    chunkDataRows = 0;
    const outputPath = chunkFilePath(outDir, baseName, partNo, rowsPerChunk);
    out = fs.createWriteStream(outputPath);
    out.write(`${header}\n`);
    parts.push({
      part: partNo,
      outputPath,
      dataRows: 0,
      bytes: 0,
    });
    return outputPath;
  };

  for await (const line of rl) {
    lineNo += 1;
    if (!line.trim()) continue;

    if (lineNo === 1) {
      header = line;
      openNextPart();
      continue;
    }

    if (chunkDataRows >= rowsPerChunk) {
      await closeStream(out);
      const current = parts[parts.length - 1];
      current.bytes = fs.statSync(current.outputPath).size;
      openNextPart();
    }

    out.write(`${line}\n`);
    chunkDataRows += 1;
    totalDataRows += 1;
    parts[parts.length - 1].dataRows = chunkDataRows;

    if (totalDataRows % 50000 === 0) {
      process.stdout.write(`\r  processed ${totalDataRows.toLocaleString()} rows (part ${partNo})...`);
    }
  }

  if (!header) {
    throw new Error('Input file has no header row');
  }

  if (out) {
    await closeStream(out);
    const current = parts[parts.length - 1];
    current.bytes = fs.statSync(current.outputPath).size;
  }

  process.stdout.write('\r');

  return {
    inputPath,
    outDir,
    inputBytes: inputStat.size,
    rowsPerChunk,
    totalDataRows,
    partCount: parts.length,
    parts,
  };
}

async function abridgeSingle(inputPath, outputPath, maxRows) {
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Input file not found: ${inputPath}`);
  }

  const inputStat = fs.statSync(inputPath);
  const out = fs.createWriteStream(outputPath);
  const rl = readline.createInterface({
    input: fs.createReadStream(inputPath),
    crlfDelay: Infinity,
  });

  let lineNo = 0;
  let dataRows = 0;
  let header = null;

  for await (const line of rl) {
    lineNo += 1;
    if (!line.trim()) continue;

    if (lineNo === 1) {
      header = line;
      out.write(`${line}\n`);
      continue;
    }

    if (dataRows >= maxRows) break;

    out.write(`${line}\n`);
    dataRows += 1;
  }

  await closeStream(out);

  if (!header) {
    throw new Error('Input file has no header row');
  }

  const outputStat = fs.statSync(outputPath);
  return {
    inputPath,
    outputPath,
    inputBytes: inputStat.size,
    outputBytes: outputStat.size,
    dataRowsWritten: dataRows,
    maxRows,
  };
}

async function main() {
  const positional = process.argv.slice(2).find((a) => !a.startsWith('--'));
  if (!positional) {
    console.error(
      'Usage: node scripts/abridge_tag_upload_csv.js <input.csv> [--rows=100000] [--out-dir=dir]\n' +
        '       node scripts/abridge_tag_upload_csv.js <input.csv> --single [--rows=N] [--out=file.csv]'
    );
    process.exit(1);
  }

  const inputPath = path.resolve(positional);
  const rowsPerChunk = Math.max(1, parseInt(parseArg('--rows') || '100000', 10));
  const singleMode = hasFlag('--single');

  const started = Date.now();

  if (singleMode) {
    const base = path.basename(inputPath, path.extname(inputPath));
    const outputPath = path.resolve(
      parseArg('--out') || path.join(path.dirname(inputPath), `${base}_abridged_${rowsPerChunk}.csv`)
    );

    console.log(`Input:  ${inputPath}`);
    console.log(`Output: ${outputPath}`);
    console.log(`Mode:   single file, first ${rowsPerChunk.toLocaleString()} rows\n`);

    const summary = await abridgeSingle(inputPath, outputPath, rowsPerChunk);
    const elapsedSec = ((Date.now() - started) / 1000).toFixed(1);

    console.log('Done.');
    console.log(`  Input size:   ${formatBytes(summary.inputBytes)}`);
    console.log(`  Output size:  ${formatBytes(summary.outputBytes)}`);
    console.log(`  Rows written: ${summary.dataRowsWritten.toLocaleString()}`);
    console.log(`  Elapsed:      ${elapsedSec}s`);
    return;
  }

  const outDir = path.resolve(parseArg('--out-dir') || defaultOutDir(inputPath));

  console.log(`Input:   ${inputPath}`);
  console.log(`Out dir: ${outDir}`);
  console.log(`Mode:    split into ${rowsPerChunk.toLocaleString()}-row chunks\n`);

  const summary = await splitCsv(inputPath, { rowsPerChunk, outDir });
  const elapsedSec = ((Date.now() - started) / 1000).toFixed(1);

  console.log('Done.');
  console.log(`  Input size:    ${formatBytes(summary.inputBytes)}`);
  console.log(`  Total rows:    ${summary.totalDataRows.toLocaleString()}`);
  console.log(`  Files created: ${summary.partCount}`);
  console.log(`  Elapsed:       ${elapsedSec}s\n`);

  for (const part of summary.parts) {
    console.log(
      `  part ${String(part.part).padStart(2, '0')}: ${formatBytes(part.bytes).padStart(8)}  ` +
        `${part.dataRows.toLocaleString().padStart(7)} rows  ${part.outputPath}`
    );
  }

  const expectedParts = Math.ceil(summary.totalDataRows / rowsPerChunk);
  if (summary.partCount !== expectedParts) {
    console.log(`\n  Note: expected ${expectedParts} part(s) from row count.`);
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
