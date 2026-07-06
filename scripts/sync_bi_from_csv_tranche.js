const path = require('path');

// FORCE development mode and correct DB name
process.env.NODE_ENV = 'development';
process.env.DB_NAME = 'ncto'; 

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const fs = require('fs');
const { parse } = require('csv-parse');
const { performance } = require('perf_hooks');
const PQueue = require('p-queue').default; 

const { sequelize } = require('../src/config/database');
const { association } = require('../src/models');

// Model imports
const { RealBeneficiary } = require('../src/models/real_beneficiary.model');
const { RealInterventionBeneficiary } = require('../src/models/realnctoInterventionBeneficiary.model');

function normalizeString(value) {
  const s = value == null ? '' : String(value).trim();
  return s.length ? s : null;
}

async function retryDb(label, fn, retries = 3, baseDelayMs = 2000) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try { return await fn(); } 
    catch (e) {
      console.error(`[${label}] Attempt ${attempt} failed: ${e.message}`);
      if (attempt >= retries) throw e;
      await new Promise(r => setTimeout(r, baseDelayMs * attempt));
    }
  }
}

function normalizeBankName(value) {
  return normalizeString(value)?.replace(/"/g, '') || null;
}

function normalizeAccountNo(value) {
  const raw = normalizeString(value);
  const digits = raw ? raw.replace(/[^\d]/g, '') : null;
  return digits && digits.length ? digits : null;
}

function makeKey(bankName, accountNo) {
  const b = (bankName || '').trim().toLowerCase();
  const a = (accountNo || '').trim();
  return `${b}|${a}`;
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

/** INTEGER column: only 0–150; dates in Age column (e.g. 1970-01-01) → null */
function normalizeAgeForDb(value) {
  const s = value == null ? '' : String(value).trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return null;
  if (/^\d{1,2}\/\d{1,2}\/\d{4}/.test(s)) return null;
  const n = parseInt(s, 10);
  if (!Number.isFinite(n)) return null;
  if (n < 0 || n > 150) return null;
  return n;
}

const AMOUNT_PER_TRANCHE = 25000;

/**
 * paidCycle on real_intervention_beneficiaries — MUST match GET …/beneficiaries?payment_cycle= and
 * scripts/update_paid_cycle_from_csv.js:
 *   EligibleForFirstTranche  → 0 (due for first payment)
 *   EligibleForSecondTranche → 1 (received first tranche)
 *   EligibleForThirdTranche  → 2
 * Legacy labels (older exports / graduated file style):
 *   FirstSecondThird → 3 (all three tranches completed on file semantics)
 *   FirstSecond      → 2
 * Unknown / empty  → 0 (not yet first tranche; safest default)
 */
function trancheStatusToPaidCycle(trancheStatus) {
  const v = String(trancheStatus == null ? '' : trancheStatus).trim();
  if (v === 'EligibleForFirstTranche') return 0;
  if (v === 'EligibleForSecondTranche') return 1;
  if (v === 'EligibleForThirdTranche') return 2;
  if (v === 'FirstSecondThird') return 3;
  if (v === 'FirstSecond') return 2;
  return null;
}

function paymentStatusToPaidCycle(raw) {
  const v = String(raw == null ? '' : raw).trim();
  if (v === 'First' || v === '1' || v === 'first') return 0;
  if (v === 'Second' || v === '2' || v === 'second') return 1;
  if (v === 'Third' || v === '3' || v === 'third') return 2;
  return null;
}

function resolvePaidCycle(trancheStatus, paymentStatus) {
  const fromTranche = trancheStatusToPaidCycle(trancheStatus);
  if (fromTranche !== null) return fromTranche;
  const fromPayment = paymentStatusToPaidCycle(paymentStatus);
  if (fromPayment !== null) return fromPayment;
  return 0;
}

function totalAmountForPaidCycle(paidCycle) {
  return Math.max(0, paidCycle) * AMOUNT_PER_TRANCHE;
}

async function main() {
  const reliefIdArg = process.argv.find((a) => /^--reliefId=/.test(a));
  const reliefId = reliefIdArg ? Number(String(reliefIdArg).split('=')[1]) : 37;
  if (!Number.isFinite(reliefId) || reliefId <= 0) {
    console.error('Invalid reliefId. Use --reliefId=37');
    process.exit(1);
  }

  const fileArg = process.argv.find((a) => a.includes('.csv'));
  const file = fileArg ? path.resolve(process.cwd(), fileArg) : null;

  const batchSize = 5000;
  const concurrency = 1;

  if (!file || !fs.existsSync(file)) {
    console.error('CSV file not found.');
    process.exit(1);
  }

  association();
  sequelize.options.logging = false;
  await sequelize.authenticate();

  console.log(`[${new Date().toISOString()}] STARTED IMPORT (create-if-missing): ${file}`);
  console.log('[SYSTEM] Matching existing beneficiaries by (bankName + accountNo).');
  console.log(`[SYSTEM] Linking beneficiaries to reliefId=${reliefId} via RealInterventionBeneficiary.`);

  const queue = new PQueue({ concurrency });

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

  let batch = [];
  let totalRead = 0;
  let totalEligible = 0;
  let totalCreated = 0;
  let totalSkippedExisting = 0;
  let totalSkippedInvalid = 0;
  let totalLinked = 0;
  let totalSkippedLinkedExisting = 0;
  let batchCounter = 0;

  const flush = async (currentBatch, currentBatchId) => {
    const start = performance.now();

    const now = new Date();

    // Build lookup sets for this batch
    const accountNos = [];
    const bankNames = [];
    const keys = new Set();
    for (const row of currentBatch) {
      const key = makeKey(row.bankName, row.accountNo);
      keys.add(key);
      accountNos.push(row.accountNo);
      bankNames.push(row.bankName);
    }

    // Fetch possible matches, then filter in JS by exact composite key.
    const existingKeySet = new Set();
    const existingKeyToId = new Map();
    if (keys.size > 0) {
      const [rows] = await retryDb('Select existing beneficiaries', () =>
        sequelize.query(
          `
          SELECT id, bankName, accountNo
          FROM real_beneficiaries
          WHERE accountNo IN (:accountNos)
            AND bankName IN (:bankNames)
          `,
          {
            replacements: { accountNos: Array.from(new Set(accountNos)), bankNames: Array.from(new Set(bankNames)) },
          }
        )
      );
      for (const r of rows || []) {
        const k = makeKey(r.bankName, String(r.accountNo));
        existingKeySet.add(k);
        existingKeyToId.set(k, r.id);
      }
    }

    const toCreate = [];
    let createdThisBatch = 0;
    let skippedExistingThisBatch = 0;
    for (const b of currentBatch) {
      const key = makeKey(b.bankName, b.accountNo);
      if (existingKeySet.has(key)) {
        skippedExistingThisBatch++;
        continue;
      }

      toCreate.push({
        fullName: b.fullName,
        surname: b.surname,
        firstName: b.firstName,
        bankName: b.bankName,
        accountNo: b.accountNo,
        stateOfOrigin: b.state,
        stateOfResidence: b.state,
        cityOfOrigin: b.lga,
        wardOfOrigin: b.ward,
        communityOfOrigin: b.community,
        dob: b.dob || '1980-01-01',
        telephoneNo: b.phone,
        legacyId: b.legacyId,
        ninBvn: b.ninBvn,
        hAddress: b.hAddress,
        householdSize: b.householdSize,
        age: b.age,
        gender: b.gender,
        nin: b.nin,
        bvn: b.bvn,
        ward_class: b.ward_class,
        nidhh: b.nidhh,
        createdAt: now,
        updatedAt: now,
      });
    }

    if (toCreate.length > 0) {
      await retryDb('Insert beneficiaries (missing only)', () => RealBeneficiary.bulkCreate(toCreate));
      createdThisBatch = toCreate.length;
    }

    // Re-select to get ids for ALL keys in this batch (created + existing)
    const keyToId = new Map(existingKeyToId);
    if (keys.size > 0) {
      const [rowsAll] = await retryDb('Select beneficiary ids (post-insert)', () =>
        sequelize.query(
          `
          SELECT id, bankName, accountNo
          FROM real_beneficiaries
          WHERE accountNo IN (:accountNos)
            AND bankName IN (:bankNames)
          `,
          {
            replacements: { accountNos: Array.from(new Set(accountNos)), bankNames: Array.from(new Set(bankNames)) },
          }
        )
      );
      for (const r of rowsAll || []) {
        keyToId.set(makeKey(r.bankName, String(r.accountNo)), r.id);
      }
    }

    // Link to relief via RealInterventionBeneficiary, skipping existing links
    const beneficiaryIds = Array.from(new Set(Array.from(keys).map((k) => keyToId.get(k)).filter(Boolean)));
    const alreadyLinkedSet = new Set();
    if (beneficiaryIds.length > 0) {
      const [linkedRows] = await retryDb('Select existing relief links', () =>
        sequelize.query(
          `
          SELECT realBeneficiaryId
          FROM real_intervention_beneficiaries
          WHERE reliefId = :reliefId
            AND realBeneficiaryId IN (:ids)
          `,
          { replacements: { reliefId, ids: beneficiaryIds } }
        )
      );
      for (const lr of linkedRows || []) {
        alreadyLinkedSet.add(lr.realBeneficiaryId);
      }
    }

    const linksToCreate = [];
    let linkedThisBatch = 0;
    let skippedLinkedExistingThisBatch = 0;
    for (const b of currentBatch) {
      const id = keyToId.get(makeKey(b.bankName, b.accountNo));
      if (!id) continue;
      if (alreadyLinkedSet.has(id)) {
        skippedLinkedExistingThisBatch++;
        continue;
      }

      const paidCycle = resolvePaidCycle(b.trancheStatus, b.paymentStatus);

      linksToCreate.push({
        reliefId,
        realBeneficiaryId: id,
        paidCycle,
        total_amount_paid: totalAmountForPaidCycle(paidCycle),
        createdAt: now,
        updatedAt: now,
      });

      alreadyLinkedSet.add(id);
      linkedThisBatch++;
    }

    if (linksToCreate.length > 0) {
      await retryDb('Insert relief links', () => RealInterventionBeneficiary.bulkCreate(linksToCreate));
    }

    totalCreated += createdThisBatch;
    totalSkippedExisting += skippedExistingThisBatch;
    totalLinked += linkedThisBatch;
    totalSkippedLinkedExisting += skippedLinkedExistingThisBatch;

    const speed = (currentBatch.length / ((performance.now() - start) / 1000)).toFixed(0);
    console.log(
      `Batch #${currentBatchId} | ${speed} r/s | Eligible: ${currentBatch.length.toLocaleString()} | Created: ${createdThisBatch.toLocaleString()} | Skipped(existing): ${skippedExistingThisBatch.toLocaleString()} | Linked: ${linkedThisBatch.toLocaleString()} | Skipped(linked): ${skippedLinkedExistingThisBatch.toLocaleString()} | Totals Created: ${totalCreated.toLocaleString()} | Totals Linked: ${totalLinked.toLocaleString()}`
    );
  };

  for await (const record of parser) {
    totalRead++;
    if (totalRead % 100000 === 0) console.log(`Reading line ${totalRead.toLocaleString()}...`);

    const bankName = normalizeBankName(
      pickField(record, ['BankName', 'BANK', 'bankName', 'bank_name'])
    );
    const accountNo = normalizeAccountNo(
      pickField(record, ['AccountNumber', 'ACCOUNT', 'accountNo', 'account_no', 'acct', 'acctno'])
    );

    if (!bankName || !accountNo) {
      totalSkippedInvalid++;
      continue;
    }

    const fullName =
      normalizeString(pickField(record, ['Name', 'fullName'])) || 'Unknown';
    const nameParts = fullName.split(/\s+/).filter(Boolean);
    const surname = nameParts[0] || 'Unknown';
    const firstName = nameParts[1] || 'Unknown';

    batch.push({
      fullName,
      surname,
      firstName,
      bankName,
      accountNo,
      state: normalizeString(pickField(record, ['State'])),
      lga: normalizeString(pickField(record, ['LGA'])),
      ward: normalizeString(pickField(record, ['Ward'])),
      community: normalizeString(pickField(record, ['Community', 'COMMUNITY'])),
      phone:
        normalizeString(pickField(record, ['TelephoneNo', 'PhoneNumber'])) || '08000000000',
      legacyId: normalizeString(pickField(record, ['LegacyId', 'legacyId', 'LEGACY_ID'])),
      ninBvn: normalizeString(pickField(record, ['NINBVN', 'NIN_BVN', 'ninBvn'])),
      hAddress: normalizeString(
        pickField(record, ['HAddress', 'ADDRESS', 'HomeAddress', 'hAddress'])
      ),
      householdSize: normalizeString(pickField(record, ['householdSize', 'HOUSEHOLD_SIZE'])),
      age: normalizeAgeForDb(pickField(record, ['Age', 'age', 'AGE'])),
      gender: normalizeString(pickField(record, ['Gender', 'gender', 'GENDER'])),
      nin: normalizeString(pickField(record, ['nid', 'NIN', 'nin'])),
      bvn: normalizeString(pickField(record, ['BVN', 'bvn'])),
      ward_class: normalizeString(pickField(record, ['Ward_Class', 'WARD_CLASS', 'ward_class'])),
      nidhh: normalizeString(pickField(record, ['nidhh', 'NIDHH'])),
      trancheStatus: normalizeString(pickField(record, ['TrancheStatus', 'trancheStatus'])),
      paymentStatus: normalizeString(pickField(record, ['PaymentStatus', 'paymentStatus'])),
    });
    totalEligible++;

    if (batch.length >= batchSize) {
      batchCounter++;
      const toProcess = [...batch];
      batch = [];
      queue.add(() => flush(toProcess, batchCounter));
      if (queue.size >= concurrency) await queue.onEmpty();
    }
  }

  if (batch.length > 0) {
    queue.add(() => flush(batch, batchCounter + 1));
  }

  await queue.onIdle();
  console.log('\nCOMPLETED.'); 
  console.log(`Total read (parsed rows): ${totalRead.toLocaleString()}`);
  console.log(`Eligible (has bankName+accountNo): ${totalEligible.toLocaleString()}`);
  console.log(`Skipped invalid (missing bankName/accountNo): ${totalSkippedInvalid.toLocaleString()}`);
  console.log(`Skipped existing (matched by bankName+accountNo): ${totalSkippedExisting.toLocaleString()}`);
  console.log(`Created new beneficiaries: ${totalCreated.toLocaleString()}`);
  console.log(`Created new relief links: ${totalLinked.toLocaleString()}`);
  console.log(`Skipped existing relief links: ${totalSkippedLinkedExisting.toLocaleString()}`);
  await sequelize.close();
}

main().catch(err => { console.error("FATAL ERROR:", err); process.exit(1); });