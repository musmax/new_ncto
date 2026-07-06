const { Op } = require('sequelize');

/**
 * Eligible for payment round N means paidCycle === N - 1 on the intervention row.
 * Round 1: not yet paid (paidCycle 0 or null).
 *
 * @param {number|string} paymentCycle - 1-based round from the client
 * @returns {object} Sequelize where fragment for BeneficiaryIntervention
 */
function paidCycleConditionForPaymentRound(paymentCycle) {
  const n = parseInt(String(paymentCycle), 10);
  if (!Number.isFinite(n) || n < 1) {
    throw new Error('payment_cycle must be a positive integer');
  }
  if (n === 1) {
    return { [Op.or]: [{ paidCycle: 0 }, { paidCycle: null }] };
  }
  return { paidCycle: n - 1 };
}

/**
 * Merges paidCycle eligibility into a where clause. If `where` already has Op.or (e.g. search `q`),
 * wraps conditions in Op.and so paidCycle is AND-ed, not overwritten.
 *
 * @param {object} where - mutated in place
 * @param {number|string|undefined|null} paymentCycle
 */
function applyPaymentRoundToWhere(where, paymentCycle) {
  if (paymentCycle === undefined || paymentCycle === null || paymentCycle === '') {
    return;
  }
  const cycleCondition = paidCycleConditionForPaymentRound(paymentCycle);

  if (where[Op.or]) {
    const { [Op.or]: searchOr, ...rest } = where;
    Object.keys(where).forEach((k) => {
      delete where[k];
    });
    Object.assign(where, {
      [Op.and]: [rest, { [Op.or]: searchOr }, cycleCondition],
    });
  } else {
    Object.assign(where, cycleCondition);
  }
}

module.exports = {
  paidCycleConditionForPaymentRound,
  applyPaymentRoundToWhere,
};
