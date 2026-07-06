const httpStatus = require('http-status');
const { Op } = require('sequelize');
const { Relief, ReliefQuota, State, Beneficiary, BeneficiaryIntervention } = require('../models');
const ApiError = require('../utils/ApiError');
const { sequelize } = require('../config/database');
const moment = require('moment');
const { RealInterventionBeneficiary } = require('../models/realnctoInterventionBeneficiary.model');

/**
 * Get statistics for the intervention dashboard
 * @param {number} reliefId
 * @returns {Promise<Object>}
 */
/**
 * Get statistics for the intervention dashboard
 * @param {number} reliefId
 * @param {Object} filters
 * @returns {Promise<Object>}
 */
const getReliefDashboardStats = async (reliefId, filters = {}) => {
    const totalBeneficiaries = await RealInterventionBeneficiary.count({ where: { reliefId } });
    const { zone, month, year } = filters;
    const relief = await Relief.findByPk(reliefId, {
        attributes: ['id', 'title', 'description', 'status', 'amount', 'createdAt'],
    });

    if (!relief) {
        throw new ApiError(httpStatus.NOT_FOUND, 'Relief not found');
    }

    // 1. Total Beneficiaries (Sum of quotas)
    // const totalBeneficiaries = await ReliefQuota.sum('quota', {
    //     where: { reliefId },
    // }) || 0;



    // 2. Verified Beneficiaries Count
    // Count from the association table 'relief_beneficiaries' but we need to filter by 'hasBeenVerified'
    // Since 'relief_beneficiaries' is a join table, we join with Beneficiary
    const verifiedBeneficiariesCount = await Beneficiary.count({
        include: [
            {
                association: 'reliefs',
                where: { id: reliefId },
                through: { attributes: [] },
            },
        ],
        where: { hasBeenVerified: true },
    });

    // 3. Total amount paid (sum of intervention rows for this relief)
    const totalAmountPaidRaw = await RealInterventionBeneficiary.sum('total_amount_paid', {
        where: { reliefId },
    });
    const totalDisbursed = totalAmountPaidRaw != null ? parseFloat(String(totalAmountPaidRaw)) : 0;

    // 3. Disbursement by Region (placeholder: Allocation by Region)
    const quotaWhere = { reliefId };

    // Apply Date Filters to ReliefQuota (assuming allocation time matters)
    if (year) {
        const startDate = moment().year(year).startOf('year').toDate();
        const endDate = moment().year(year).endOf('year').toDate();
        quotaWhere.createdAt = { [Op.between]: [startDate, endDate] };
    }
    if (month && year) {
        const startDate = moment().year(year).month(month).startOf('month').toDate();
        const endDate = moment().year(year).month(month).endOf('month').toDate();
        quotaWhere.createdAt = { [Op.between]: [startDate, endDate] };
    } else if (month) {
        const currentYear = moment().year();
        const startDate = moment().year(currentYear).month(month).startOf('month').toDate();
        const endDate = moment().year(currentYear).month(month).endOf('month').toDate();
        quotaWhere.createdAt = { [Op.between]: [startDate, endDate] };
    }

    const stateWhere = {};
    if (zone) {
        stateWhere.region = zone;
    }

    const regionalQuotas = await ReliefQuota.findAll({
        where: quotaWhere,
        include: [
            {
                model: State,
                as: 'state_quotas',
                attributes: ['region'],
                where: stateWhere,
            },
        ],
        attributes: [
            [sequelize.fn('SUM', sequelize.col('quota')), 'totalQuota'],
            [sequelize.col('state_quotas.region'), 'region'],
        ],
        group: ['state_quotas.region'],
        raw: true,
    });

    const disbursementByRegion = regionalQuotas.map(q => ({
        region: q.region || 'Unknown',
        amount: 0, // Mocked as requested
        allocation: parseInt(q.totalQuota, 10),
    }));

    // 4. Monthly Disbursement (Mocked)
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const monthlyDisbursement = months.map((month, index) => {
        // Current month implementation: Put the full amount in the month the relief was created
        const createdDate = new Date(relief.createdAt);
        const createdMonth = createdDate.getMonth(); // 0-indexed

        return {
            month,
            amount: createdMonth === index ? 0 : 0, // User requested all 0 for now
        };
    });

    return {
        relief: {
            title: relief.title,
            description: relief.description,
            status: relief.status,
        },
        stats: {
            // totalDisbursed: parseFloat(relief.amount),
            totalBeneficiaries,
            verifiedBeneficiaries: totalBeneficiaries,
            totalDisbursed,
        },
        charts: {
            disbursementByRegion,
            monthlyDisbursement,
        },
    };
};

module.exports = {
    getReliefDashboardStats,
};
