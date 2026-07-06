/**
 * SQL + helpers for POST /payments/initiate-db-pending only.
 * Normal initiate uses paymentProcessing.job.js + DB beneficiaries — do not mix logic here.
 */
const { Op } = require('sequelize');
const httpStatus = require('http-status');
const { sequelize } = require('../config/database');
const ApiError = require('../utils/ApiError');
const logger = require('../config/logger');
const { State } = require('../models/state.model');
const { RealBeneficiary } = require('../models/real_beneficiary.model');

const normalizeState = (s) => String(s || '').trim().toUpperCase();

const BANK_READY_SQL = `
  AND rb.accountNo IS NOT NULL AND TRIM(rb.accountNo) <> ''
  AND (
    (rb.bankCode IS NOT NULL AND TRIM(rb.bankCode) <> '')
    OR (rb.bankName IS NOT NULL AND TRIM(rb.bankName) <> '')
  )
`;

const STATE_MATCH_SQL = `AND UPPER(TRIM(rb.stateOfResidence)) = :stateName`;

const PENDING_IDS_SQL = `
  SELECT rrrp.realBeneficiaryId AS realBeneficiaryId
  FROM real_relief_request_payments rrrp
  INNER JOIN real_beneficiaries rb ON rb.id = rrrp.realBeneficiaryId
  LEFT JOIN new_payments np ON np.schedulerId = :schedulerId
    AND np.payment_cycle = :paymentCycle
    AND np.realBeneficiaryId = rrrp.realBeneficiaryId
  WHERE rrrp.paymentApprovalId = :paymentApprovalId
    ${STATE_MATCH_SQL}
    ${BANK_READY_SQL}
    AND np.id IS NULL
    AND rrrp.realBeneficiaryId > :lastId
  ORDER BY rrrp.realBeneficiaryId ASC
  LIMIT :limit
`;

const withDbRetry = async (label, fn, { retries = 2, delayMs = 3000 } = {}) => {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const start = Date.now();
    try {
      const result = await fn();
      logger.info(`[db-pending-sql] ${label} ok attempt=${attempt + 1} ms=${Date.now() - start}`);
      return result;
    } catch (err) {
      lastErr = err;
      const msg = err && err.message ? err.message : String(err);
      logger.error(`[db-pending-sql] ${label} FAILED attempt=${attempt + 1} ms=${Date.now() - start} msg=${msg}`);
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, delayMs * (attempt + 1)));
      }
    }
  }
  const wrap = new Error(`[db-pending-sql] ${label} failed after ${retries + 1} attempt(s): ${lastErr.message}`);
  wrap.cause = lastErr;
  throw wrap;
};

const resolveStateFilter = async ({ state, stateId }) => {
  if (stateId != null && stateId !== '') {
    const row = await State.findByPk(Number(stateId));
    if (!row) {
      throw new ApiError(httpStatus.BAD_REQUEST, `Unknown stateId=${stateId}`);
    }
    return { stateName: normalizeState(row.name), stateId: row.id };
  }
  const stateNorm = normalizeState(state);
  if (!stateNorm) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'state or stateId is required');
  }
  const row = await State.findOne({
    where: sequelize.where(sequelize.fn('UPPER', sequelize.col('name')), stateNorm),
  });
  return { stateName: stateNorm, stateId: row ? row.id : null };
};

const countApprovalEligibleForState = async ({ paymentApprovalId, stateName }) => {
  const [rows] = await sequelize.query(
    `
    SELECT COUNT(DISTINCT rrrp.realBeneficiaryId) AS cnt
    FROM real_relief_request_payments rrrp
    INNER JOIN real_beneficiaries rb ON rb.id = rrrp.realBeneficiaryId
    WHERE rrrp.paymentApprovalId = :paymentApprovalId
      ${STATE_MATCH_SQL}
      ${BANK_READY_SQL}
    `,
    { replacements: { paymentApprovalId, stateName } }
  );
  return Number(rows[0]?.cnt || 0);
};

const countOnApprovalForState = countApprovalEligibleForState;

const countExistingNewPayments = async ({ schedulerId, paymentCycle, stateName }) => {
  const [rows] = await sequelize.query(
    `
    SELECT COUNT(DISTINCT np.realBeneficiaryId) AS cnt
    FROM new_payments np
    INNER JOIN real_beneficiaries rb ON rb.id = np.realBeneficiaryId
    WHERE np.schedulerId = :schedulerId
      AND np.payment_cycle = :paymentCycle
      ${STATE_MATCH_SQL}
    `,
    { replacements: { schedulerId, paymentCycle, stateName } }
  );
  return Number(rows[0]?.cnt || 0);
};

const estimatePendingCount = async (ctx) => {
  const [eligible, existing] = await Promise.all([
    countApprovalEligibleForState(ctx),
    countExistingNewPayments(ctx),
  ]);
  return Math.max(0, eligible - existing);
};

const fetchPendingBeneficiaryIds = async ({
  paymentApprovalId,
  schedulerId,
  paymentCycle,
  stateName,
  lastId,
  limit,
}) => {
  const [rows] = await sequelize.query(PENDING_IDS_SQL, {
    replacements: {
      paymentApprovalId,
      schedulerId,
      paymentCycle,
      stateName,
      lastId: lastId || 0,
      limit,
    },
  });
  return rows.map((r) => Number(r.realBeneficiaryId));
};

async function* streamPendingBeneficiaryIdChunks(ctx, chunkSize) {
  let lastId = 0;
  let chunkNo = 0;
  while (true) {
    chunkNo += 1;
    const ids = await withDbRetry(
      `fetchPendingIds chunk=${chunkNo} lastId=${lastId}`,
      () => fetchPendingBeneficiaryIds({ ...ctx, lastId, limit: chunkSize })
    );
    if (!ids.length) break;
    yield ids;
    lastId = ids[ids.length - 1];
  }
}

const loadBeneficiariesByIds = async (ids) => {
  if (!ids.length) return [];
  return RealBeneficiary.findAll({
    where: { id: { [Op.in]: ids } },
    attributes: ['id', 'accountNo', 'accountName', 'fullName', 'bankCode', 'bankName', 'stateOfResidence'],
  });
};

module.exports = {
  normalizeState,
  resolveStateFilter,
  withDbRetry,
  countApprovalEligibleForState,
  countOnApprovalForState,
  countExistingNewPayments,
  estimatePendingCount,
  fetchPendingBeneficiaryIds,
  streamPendingBeneficiaryIdChunks,
  loadBeneficiariesByIds,
};
