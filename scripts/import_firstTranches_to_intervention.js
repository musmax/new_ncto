/**
 * Streaming importer for firstTranches.csv (3.4GB+)
 *
 * Usage:
 *   node scripts/import_firstTranches_to_intervention.js --reliefId 7 --file "c:\path\firstTranches.csv"
 *
 * Optional:
 *   --batchSize 2000
 *   --limit 50000           (stop after N data rows)
 *   --startLine 2           (1 = header, 2 = first data row)
 */
const path = require('path');

// Ensure we use DB_URL from .env without the "-test" suffix.
// src/config/config appends "-test" when NODE_ENV === "test".
if (!process.env.NODE_ENV || process.env.NODE_ENV === 'test') {
  process.env.NODE_ENV = 'development';
}

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const fs = require('fs');
const { parse } = require('csv-parse');
const { Op } = require('sequelize');

const { sequelize } = require('../src/config/database');
const { association } = require('../src/models');
const { Beneficiary } = require('../src/models/beneficiary.model');
const { BeneficiaryIntervention } = require('../src/models/beneficiaryIntervention.model');

function getArg(flag, fallback = undefined) {
  const idx = process.argv.indexOf(flag);
  if (idx === -1) return fallback;
  return process.argv[idx + 1] ?? fallback;
}

function hasFlag(flag) {
  return process.argv.includes(flag);
}

function toInt(value, fallback = null) {
  const n = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeString(value) {
  const s = value == null ? '' : String(value).trim();
  return s.length ? s : null;
}

function splitName(fullName) {
  const name = normalizeString(fullName);
  if (!name) return { firstName: null, otherName: null, surname: null, fullName: null };
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return { firstName: parts[0], otherName: null, surname: null, fullName: name };
  if (parts.length === 2) return { firstName: parts[0], otherName: null, surname: parts[1], fullName: name };
  return {
    firstName: parts[0],
    otherName: parts.slice(1, -1).join(' ') || null,
    surname: parts[parts.length - 1],
    fullName: name,
  };
}

function mapGender(value) {
  const s = normalizeString(value);
  if (!s) return null;
  const g = s.toLowerCase();
  if (g === 'male' || g === 'female') return g;
  return null;
}

async function fetchExistingBeneficiariesByKeys({ legacyIds, acctPairs, phoneNamePairs }) {
  const byLegacyId = new Map();
  const byAccount = new Map();
  const byPhoneName = new Map();

  if (acctPairs.length) {
    const acctNos = Array.from(new Set(acctPairs.map((p) => p.accountNo)));
    const bankNames = Array.from(new Set(acctPairs.map((p) => p.bankName)));
    const rows = await Beneficiary.findAll({
      where: {
        accountNo: { [Op.in]: acctNos },
        bankName: { [Op.in]: bankNames },
      },
      attributes: ['id', 'legacyId', 'bankName', 'accountNo', 'telephoneNo', 'fullName'],
      raw: true,
    });
    rows.forEach((b) => {
      const key = `${String(b.bankName)}|${String(b.accountNo)}`;
      byAccount.set(key, b);
    });
  }

  return { byLegacyId, byAccount, byPhoneName };
}

async function main() {
  const reliefId = toInt(getArg('--reliefId'));
  const file = getArg('--file');
  const batchSize = toInt(getArg('--batchSize', '2000'), 2000);
  const limit = toInt(getArg('--limit', ''), null);
  const startLine = toInt(getArg('--startLine', '2'), 2);
  const skipSync = hasFlag('--skipSync');

  if (!reliefId || !file) {
    throw new Error('Missing required args. Example: --reliefId 7 --file "c:\\path\\firstTranches.csv"');
  }
  if (!fs.existsSync(file)) {
    throw new Error(`File not found: ${file}`);
  }

  // Ensure model associations are registered (important for FK columns / sync environments)
  association();

  // Reduce console noise during long imports
  sequelize.options.logging = false;

  // eslint-disable-next-line no-console
  console.log(
    `Starting import. reliefId=${reliefId} batchSize=${batchSize} startLine=${startLine} limit=${limit ?? 'none'} skipSync=${skipSync}`
  );

  await sequelize.authenticate();

  if (!skipSync) {
    // Ensure required columns/indexes exist for this import.
    // This is intentionally scoped to the tables we write to.
    // eslint-disable-next-line no-console
    console.log('Syncing schema (alter) ...');
    await Beneficiary.sync({ alter: true });
    await BeneficiaryIntervention.sync({ alter: true });
    // eslint-disable-next-line no-console
    console.log('Schema sync complete.');
  }

  const parser = fs.createReadStream(file).pipe(
    parse({
      columns: true,
      relax_column_count: true,
      relax_quotes: true,
      skip_empty_lines: true,
      trim: true,
    })
  );

  let seen = 0;
  let processed = 0;
  let batch = [];

  const flush = async () => {
    if (!batch.length) return;

    // Build unique key sets for "find existing"
    const acctPairs = [];

    batch.forEach((r) => {
      if (r.bankName && r.accountNo) acctPairs.push({ bankName: r.bankName, accountNo: r.accountNo });
    });

    const uniqAcctKey = new Set();
    const uniqAcct = [];
    for (const p of acctPairs) {
      const k = `${p.bankName}|${p.accountNo}`;
      if (uniqAcctKey.has(k)) continue;
      uniqAcctKey.add(k);
      uniqAcct.push(p);
    }

    const { byLegacyId, byAccount, byPhoneName } = await fetchExistingBeneficiariesByKeys({
      acctPairs: uniqAcct,
    });

    const toCreate = [];
    const createKeySet = new Set();

    for (const r of batch) {
      // determine existing by strongest available key
      const acct = r.bankName && r.accountNo ? byAccount.get(`${r.bankName}|${r.accountNo}`) : null;
      const existing = acct;

      if (existing) {
        r.beneficiaryId = existing.id;
        continue;
      }

      // prevent duplicates within the create list (same keys within batch)
      const k =
        (r.bankName && r.accountNo && `acct:${r.bankName}|${r.accountNo}`) || `row:${r._rowNo}`;
      if (createKeySet.has(k)) continue;
      createKeySet.add(k);
      toCreate.push(r);
    }

    if (toCreate.length) {
      await Beneficiary.bulkCreate(
        toCreate.map((r) => ({
          surname: r.surname,
          firstName: r.firstName,
          otherName: r.otherName,
          fullName: r.fullName,
          telephoneNo: r.telephoneNo,
          sex: r.sex,
          age: r.age,
          register: r.register,
          ward: r.ward,
          community: r.community,
          haAddress: r.haAddress,
          legacyId: r.legacyId,
          stateOfResidence: r.stateOfResidence,
          bankName: r.bankName,
          accountNo: r.accountNo,
          accountName: r.accountName,
          nidhh: r.nidhh,
          accountBalance: 0,
          hasBeenVerified: false,
        })),
        { ignoreDuplicates: false }
      );

      // Re-fetch to resolve beneficiary IDs for new rows (by legacy/account/phone+name)
      const { byLegacyId: byLegacy2, byAccount: byAcct2, byPhoneName: byPhone2 } = await fetchExistingBeneficiariesByKeys({
        acctPairs: uniqAcct,
      });

      for (const r of batch) {
        if (r.beneficiaryId) continue;
        const acct = r.bankName && r.accountNo ? byAcct2.get(`${r.bankName}|${r.accountNo}`) : null;
        const existing = acct;
        if (existing) r.beneficiaryId = existing.id;
      }
    }

    // Create BeneficiaryIntervention rows (skip those without beneficiaryId)
    const interventionRows = batch
      .filter((r) => r.beneficiaryId)
      .map((r) => ({
        reliefId,
        beneficiaryId: r.beneficiaryId,
        surname: r.surname,
        firstName: r.firstName,
        otherName: r.otherName,
        fullName: r.fullName,
        telephoneNo: r.telephoneNo,
        sex: r.sex,
        age: r.age,
        register: r.register,
        ward: r.ward,
        community: r.community,
        haAddress: r.haAddress,
        legacyId: r.legacyId,
        stateOfResidence: r.stateOfResidence,
        bankName: r.bankName,
        accountNo: r.accountNo,
        accountName: r.accountName,
        nidhh: r.nidhh,
        accountBalance: 0,
        hasBeenVerified: false,
      }));

    if (interventionRows.length) {
      await BeneficiaryIntervention.bulkCreate(interventionRows, { ignoreDuplicates: true });
    }

    processed += batch.length;
    // eslint-disable-next-line no-console
    console.log(`Processed ${processed.toLocaleString()} row(s)...`);
    batch = [];
  };

  // We need line numbers for skip support; csv-parse doesn't expose raw line by default.
  // We approximate using row counter: header is line 1, first data row is line 2.
  for await (const record of parser) {
    seen += 1;
    const currentLine = seen + 1; // +1 for header
    if (currentLine < startLine) continue;

    const name = record.Name || record.name;
    const parts = splitName(name);

    const telephoneNo = normalizeString(record.TelephoneNo) || normalizeString(record.PhoneNumber);
    const age = toInt(record.Age, null);
    const bankName = normalizeString(record.BankName);
    const accountNoRaw = normalizeString(record.AccountNumber);
    const accountNo = accountNoRaw ? accountNoRaw.replace(/[^\d]/g, '') : null;
    const accountName = normalizeString(record.AccountName);

    batch.push({
      _rowNo: currentLine,
      surname: parts.surname,
      firstName: parts.firstName,
      otherName: parts.otherName,
      fullName: parts.fullName,
      telephoneNo,
      sex: mapGender(record.Gender),
      age,
      register: normalizeString(record.Register),
      ward: normalizeString(record.Ward),
      community: normalizeString(record.Community),
      haAddress: normalizeString(record.HAddress),
      legacyId: normalizeString(record.LegacyId),
      stateOfResidence: normalizeString(record.State),
      bankName,
      accountNo,
      accountName,
      nidhh: normalizeString(record.nidhh),
      beneficiaryId: null,
    });

    if (batch.length >= batchSize) {
      await flush();
    }
    if (limit != null && processed + batch.length >= limit) {
      break;
    }
  }

  await flush();
  await sequelize.close();
  // eslint-disable-next-line no-console
  console.log('Done.');
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Import failed.');
  // eslint-disable-next-line no-console
  if (err?.name) console.error('name:', err.name);
  // eslint-disable-next-line no-console
  if (err?.parent?.code) console.error('code:', err.parent.code);
  // eslint-disable-next-line no-console
  if (err?.parent?.errno) console.error('errno:', err.parent.errno);
  // eslint-disable-next-line no-console
  if (err?.parent?.sqlState) console.error('sqlState:', err.parent.sqlState);
  // eslint-disable-next-line no-console
  if (err?.parent?.sqlMessage) console.error('sqlMessage:', err.parent.sqlMessage);
  // eslint-disable-next-line no-console
  if (err?.message) console.error('message:', err.message);
  // eslint-disable-next-line no-console
  console.error(err);
  process.exitCode = 1;
});

