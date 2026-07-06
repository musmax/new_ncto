const { Relief, Organisation, Beneficiary, ReliefSponsor, Category, Region } = require('../models');
const { sequelize } = require('../config/database');
const { Op } = require('sequelize');
const moment = require('moment');

/**
 * Get super-admin dashboard statistics
 * @returns {Promise<Object>}
 */
/**
 * Get super-admin dashboard statistics
 * @param {Object} filters
 * @returns {Promise<Object>}
 */
const getAdminDashboardStats = async (filters = {}) => {
    const { zone, month, year } = filters;
    // 1. Top Cards
    const totalInterventions = await Relief.count();
    const ongoingInterventions = await Relief.count({
        where: { status: 'approved' },
    });
    const totalOrganizations = await Organisation.count();

    // 2. Demographics - Gender
    const genderStats = await Beneficiary.findAll({
        attributes: [
            'sex',
            [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
        ],
        group: ['sex'],
    });

    const beneficiariesByGender = {
        male: 0,
        female: 0,
        total: 0,
    };

    genderStats.forEach((stat) => {
        const sex = stat.getDataValue('sex');
        const count = parseInt(stat.getDataValue('count'), 10);
        if (sex === 'male') beneficiariesByGender.male = count;
        if (sex === 'female') beneficiariesByGender.female = count;
        beneficiariesByGender.total += count;
    });

    // Calculate percentages
    const totalForGender = beneficiariesByGender.total || 1;
    beneficiariesByGender.malePercentage = Math.round((beneficiariesByGender.male / totalForGender) * 100);
    beneficiariesByGender.femalePercentage = Math.round((beneficiariesByGender.female / totalForGender) * 100);

    // 3. Demographics - Age
    // Bins: 18-24, 25-34, 35-44 (added to cover gap), 44-54, 55+
    const beneficiaries = await Beneficiary.findAll({
        attributes: ['dob'],
    });

    const ageGroups = {
        '18-24': 0,
        '25-34': 0,
        '35-44': 0,
        '44-54': 0,
        '55+': 0,
    };

    beneficiaries.forEach((b) => {
        const age = moment().diff(moment(b.dob), 'years');
        if (age >= 18 && age <= 24) ageGroups['18-24']++;
        else if (age >= 25 && age <= 34) ageGroups['25-34']++;
        else if (age >= 35 && age <= 44) ageGroups['35-44']++;
        else if (age >= 44 && age <= 54) ageGroups['44-54']++;
        else if (age >= 55) ageGroups['55+']++;
    });

    // 4. Additional Stats
    const interventionSponsors = await ReliefSponsor.count();
    const pendingInterventions = await Relief.count({
        where: {
            status: {
                [Op.in]: ['pending', 'pending-approval', 'under-review'],
            },
        },
    });
    const totalLivelihood = await Beneficiary.count({
        distinct: true,
        col: 'nidhh',
    });
    const totalBeneficiariesCount = beneficiariesByGender.total;

    // 5. Charts (Mocked Trends)
    const monthlyDisbursement = [
        { month: 'JAN', amount: 0 },
        { month: 'FEB', amount: 0 },
        { month: 'MAR', amount: 0 },
        { month: 'APR', amount: 0 },
        { month: 'MAY', amount: 0 },
        { month: 'JUN', amount: 0 },
        { month: 'JUL', amount: 0 },
        { month: 'AUG', amount: 0 },
        { month: 'SEP', amount: 0 },
        { month: 'OCT', amount: 0 },
        { month: 'NOV', amount: 0 },
        { month: 'DEC', amount: 0 },
    ];

    // Build Where Clauses based on filters
    const reliefWhere = {};
    if (year) {
        const startDate = moment().year(year).startOf('year').toDate();
        const endDate = moment().year(year).endOf('year').toDate();
        reliefWhere.createdAt = { [Op.between]: [startDate, endDate] };
    }
    if (month && year) {
        // If both month and year are present
        const startDate = moment().year(year).month(month).startOf('month').toDate();
        const endDate = moment().year(year).month(month).endOf('month').toDate();
        reliefWhere.createdAt = { [Op.between]: [startDate, endDate] };
    } else if (month) {
        // If only month is present, we might want current year or just ignore? 
        // Typically month implies current year if year not specified, or all years.
        // Let's assume current year if not specified, for safety, or better:
        // matching month across any year is rare. Let's assume current year.
        const currentYear = moment().year();
        const startDate = moment().year(currentYear).month(month).startOf('month').toDate();
        const endDate = moment().year(currentYear).month(month).endOf('month').toDate();
        reliefWhere.createdAt = { [Op.between]: [startDate, endDate] };
    }

    const regionWhere = {};
    if (zone) {
        regionWhere.title = zone;
    }

    // Disbursement by Region (Sum of Relief Amounts per Region)
    // Note: If a relief spans multiple regions, its full amount is counted for each (Data limitation)
    const disbursementRegionsData = await Region.findAll({
        attributes: ['title', [sequelize.fn('SUM', sequelize.col('reliefs.amount')), 'totalAmount']],
        where: regionWhere,
        include: [
            {
                model: Relief,
                as: 'reliefs',
                attributes: [],
                where: reliefWhere,
                through: { attributes: [] },
            },
        ],
        group: ['region.id', 'region.title'],
    });

    const disbursementByRegion = disbursementRegionsData.map((r) => ({
        region: r.title,
        amount: parseFloat(r.getDataValue('totalAmount')) || 0,
    }));

    const regionsData = await Region.findAll({
        attributes: ['title', [sequelize.fn('COUNT', sequelize.col('reliefs.id')), 'count']],
        include: [
            {
                model: Relief,
                as: 'reliefs',
                attributes: [],
                through: { attributes: [] },
            },
        ],
        group: ['region.id', 'region.title'],
    });

    const interventionByRegion = regionsData.map((r) => ({
        region: r.title,
        count: parseInt(r.getDataValue('count'), 10),
    }));

    return {
        topCards: {
            totalInterventions,
            ongoingInterventions,
            totalOrganizations,
        },
        demographics: {
            gender: beneficiariesByGender,
            age: ageGroups,
        },
        additionalStats: {
            interventionSponsors,
            pendingInterventions,
            totalLivelihood,
            totalBeneficiaries: totalBeneficiariesCount,
        },
        charts: {
            monthlyDisbursement,
            disbursementByRegion,
            interventionByRegion,
        },
    };
};

module.exports = {
    getAdminDashboardStats,
};
