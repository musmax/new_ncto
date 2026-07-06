const httpStatus = require('http-status');
const { sequelize } = require('../config/database');
const { Relief } = require('../models/relief.model');
const ApiError = require('../utils/ApiError');

const TRANCHE_LABELS = {
  0: 'EligibleForFirstTranche',
  1: 'EligibleForSecondTranche',
  2: 'EligibleForThirdTranche',
};

function normalizeStateKey(name) {
  if (name == null) return '';
  return String(name)
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

function emptyTrancheCounts() {
  return { 0: 0, 1: 0, 2: 0, null: 0, other: 0 };
}

/**
 * State × paidCycle breakdown for beneficiaries with a given tag on a relief.
 * Mirrors "States breakdown by trenches.csv" (First / Second / Third per state).
 */
const getTagPaymentBreakdown = async (reliefId, tag) => {
  const rid = Number(reliefId);
  const normalizedTag = tag == null ? '' : String(tag).trim();

  if (!Number.isFinite(rid) || rid <= 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'reliefId is required');
  }
  if (!normalizedTag) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'tag is required');
  }

  const relief = await Relief.findByPk(rid, { attributes: ['id', 'title'] });
  if (!relief) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Relief not found');
  }

  const [rows] = await sequelize.query(
    `
    SELECT
      UPPER(TRIM(REPLACE(COALESCE(rb.stateOfResidence, ''), '  ', ' '))) AS stateKey,
      rib.paidCycle AS paidCycle,
      COUNT(*) AS cnt
    FROM real_intervention_beneficiaries rib
    INNER JOIN real_beneficiaries rb ON rb.id = rib.realBeneficiaryId
    WHERE rb.tag = :tag
      AND rib.reliefId = :reliefId
      AND rib.deletedAt IS NULL
    GROUP BY stateKey, rib.paidCycle
    ORDER BY stateKey, rib.paidCycle
    `,
    { replacements: { reliefId: rid, tag: normalizedTag } }
  );

  const [[beneficiaryOnly]] = await sequelize.query(
    `
    SELECT COUNT(*) AS cnt
    FROM real_beneficiaries rb
    WHERE rb.tag = :tag
      AND NOT EXISTS (
        SELECT 1 FROM real_intervention_beneficiaries rib
        WHERE rib.realBeneficiaryId = rb.id
          AND rib.reliefId = :reliefId
          AND rib.deletedAt IS NULL
      )
    `,
    { replacements: { reliefId: rid, tag: normalizedTag } }
  );

  const byState = new Map();

  for (const r of rows || []) {
    const rawKey = normalizeStateKey(r.stateKey);
    const state = rawKey || 'UNSPECIFIED';
    if (!byState.has(state)) byState.set(state, emptyTrancheCounts());
    const m = byState.get(state);
    const pc = r.paidCycle;
    const n = Number(r.cnt) || 0;
    if (pc === null || pc === undefined) m.null += n;
    else if (pc === 0 || pc === 1 || pc === 2) m[pc] += n;
    else m.other += n;
  }

  const national = emptyTrancheCounts();
  const byStateList = [];

  for (const [state, counts] of [...byState.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const first = counts[0];
    const second = counts[1];
    const third = counts[2];
    const total = first + second + third + counts.null + counts.other;

    national[0] += first;
    national[1] += second;
    national[2] += third;
    national.null += counts.null;
    national.other += counts.other;

    byStateList.push({
      state,
      EligibleForFirstTranche: first,
      EligibleForSecondTranche: second,
      EligibleForThirdTranche: third,
      paidCycleNull: counts.null,
      paidCycleOther: counts.other,
      totalPerState: total,
    });
  }

  const grandTotal =
    national[0] + national[1] + national[2] + national.null + national.other;

  return {
    reliefId: rid,
    reliefTitle: relief.title,
    tag: normalizedTag,
    filters: {
      reliefId: rid,
      tag: normalizedTag,
      interventionDeletedAt: null,
    },
    totals: {
      EligibleForFirstTranche: national[0],
      EligibleForSecondTranche: national[1],
      EligibleForThirdTranche: national[2],
      paidCycleNull: national.null,
      paidCycleOther: national.other,
      grandTotal,
    },
    totalsByPaidCycle: {
      [TRANCHE_LABELS[0]]: national[0],
      [TRANCHE_LABELS[1]]: national[1],
      [TRANCHE_LABELS[2]]: national[2],
    },
    byState: byStateList,
    meta: {
      stateCount: byStateList.length,
      beneficiariesWithTagButNoInterventionLink: Number(beneficiaryOnly?.cnt ?? 0),
      hasStructuralIssues: national.null > 0 || national.other > 0,
    },
  };
};

/**
 * Distinct tags used on beneficiaries linked to a relief (for UI pickers).
 */
const listTagsForRelief = async (reliefId) => {
  const rid = Number(reliefId);
  if (!Number.isFinite(rid) || rid <= 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'reliefId is required');
  }

  const relief = await Relief.findByPk(rid, { attributes: ['id'] });
  if (!relief) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Relief not found');
  }

  const [rows] = await sequelize.query(
    `
    SELECT DISTINCT rb.tag AS tag, COUNT(*) AS beneficiaryCount
    FROM real_beneficiaries rb
    INNER JOIN real_intervention_beneficiaries rib ON rib.realBeneficiaryId = rb.id
    WHERE rib.reliefId = :reliefId
      AND rib.deletedAt IS NULL
      AND rb.tag IS NOT NULL
      AND TRIM(rb.tag) != ''
    GROUP BY rb.tag
    ORDER BY rb.tag
    `,
    { replacements: { reliefId: rid } }
  );

  return {
    reliefId: rid,
    tags: (rows || []).map((r) => ({
      tag: String(r.tag).trim(),
      beneficiaryCount: Number(r.beneficiaryCount) || 0,
    })),
  };
};

module.exports = {
  getTagPaymentBreakdown,
  listTagsForRelief,
  TRANCHE_LABELS,
};
