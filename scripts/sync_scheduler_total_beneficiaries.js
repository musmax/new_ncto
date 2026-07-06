/**
 * Set `relief_payment_schedulers.totalBeneficiaries` from the many-to-many join
 * `real_relief_request_payment`: COUNT(DISTINCT realBeneficiaryId) per `paymentApprovalId`.
 *
 * Scope:
 *   - Schedulers with `isDeleted` false or null (not soft-deleted by flag)
 *   - Excludes paranoid-deleted schedulers (`deletedAt` IS NULL) via Sequelize defaultScope
 *
 * Usage:
 *   node scripts/sync_scheduler_total_beneficiaries.js --dryRun
 *   node scripts/sync_scheduler_total_beneficiaries.js
 *   node scripts/sync_scheduler_total_beneficiaries.js --paymentApprovalId=42
 */

const path = require('path');

process.env.NODE_ENV = 'development';
process.env.DB_NAME = 'ncto';

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { Op } = require('sequelize');
const { sequelize } = require('../src/config/database');
const { association } = require('../src/models');
const { ReliefPaymentScheduler } = require('../src/models/reliefPaymentScheduler.model');
const { RealReliefRequestPayment } = require('../src/models/realReliefRequestPayment.model');

async function main() {
  const dryRun = process.argv.includes('--dryRun') || process.argv.includes('--dry-run');
  const paArg = process.argv.find((a) => /^--paymentApprovalId=/.test(a));
  const paymentApprovalIdFilter = paArg ? Number(String(paArg).split('=')[1]) : null;

  association();
  sequelize.options.logging = false;
  await sequelize.authenticate();

  const where = {
    [Op.or]: [{ isDeleted: false }, { isDeleted: null }],
  };
  if (Number.isFinite(paymentApprovalIdFilter) && paymentApprovalIdFilter > 0) {
    where.paymentApprovalId = paymentApprovalIdFilter;
  }

  const schedulers = await ReliefPaymentScheduler.findAll({
    where,
    attributes: ['id', 'paymentApprovalId', 'totalBeneficiaries'],
    order: [['id', 'ASC']],
  });

  console.log(`Schedulers to process: ${schedulers.length.toLocaleString()}${dryRun ? ' (dry run)' : ''}\n`);

  /** @type {Map<number, number>} */
  const countByApprovalId = new Map();
  async function distinctBeneficiaryCount(paymentApprovalId) {
    if (paymentApprovalId == null) return 0;
    if (countByApprovalId.has(paymentApprovalId)) return countByApprovalId.get(paymentApprovalId);
    const cnt = await RealReliefRequestPayment.count({
      distinct: true,
      col: 'realBeneficiaryId',
      where: { paymentApprovalId },
    });
    countByApprovalId.set(paymentApprovalId, cnt);
    return cnt;
  }

  let updated = 0;
  let unchanged = 0;
  let zeroApproval = 0;

  for (const s of schedulers) {
    let cnt = 0;
    if (s.paymentApprovalId != null) {
      cnt = await distinctBeneficiaryCount(s.paymentApprovalId);
    } else {
      zeroApproval++;
    }

    if (Number(s.totalBeneficiaries) === cnt) {
      unchanged++;
      continue;
    }

    if (dryRun) {
      console.log(
        `id=${s.id} paymentApprovalId=${s.paymentApprovalId ?? 'null'} old=${s.totalBeneficiaries} new=${cnt}`
      );
      updated++;
      continue;
    }

    await s.update({ totalBeneficiaries: cnt });
    updated++;
  }

  console.log('\n========== SUMMARY ==========');
  console.log(`Processed schedulers:     ${schedulers.length.toLocaleString()}`);
  console.log(`${dryRun ? 'Would update' : 'Updated'} (value changed):  ${updated.toLocaleString()}`);
  console.log(`Unchanged (already match): ${unchanged.toLocaleString()}`);
  console.log(`Missing paymentApprovalId: ${zeroApproval.toLocaleString()}`);
  console.log(`dryRun: ${dryRun}`);
  console.log('============================\n');

  await sequelize.close();
}

main().catch((e) => {
  console.error('FATAL:', e);
  process.exit(1);
});
