const httpStatus = require('http-status');
const { ReliefSetting } = require('../models');
const ApiError = require('../utils/ApiError');

/**
 * Get all settings for a relief
 * @param {Number} reliefId
 * @returns {Promise<ReliefSetting[]>}
 */
const getReliefSettings = async (reliefId) => {
    return ReliefSetting.findAll({
        where: { reliefId },
    });
};

/**
 * Create or update a relief setting
 * @param {Number} reliefId
 * @param {String} key
 * @param {any} value
 * @returns {Promise<ReliefSetting>}
 */
const updateReliefSetting = async (reliefId, key, value) => {
    const [setting, created] = await ReliefSetting.upsert({
        reliefId,
        key,
        value: typeof value === 'object' ? JSON.stringify(value) : value,
    });
    return setting;
};

/**
 * Update multiple settings for a relief
 * @param {Number} reliefId
 * @param {Object} settingsObj
 * @returns {Promise<void>}
 */
const updateBulkReliefSettings = async (reliefId, settingsObj) => {
    const settingsArray = Object.entries(settingsObj).map(([key, value]) => ({
        reliefId,
        key,
        value: typeof value === 'object' ? JSON.stringify(value) : value,
    }));

    for (const setting of settingsArray) {
        await ReliefSetting.upsert(setting);
    }
};

module.exports = {
    getReliefSettings,
    updateReliefSetting,
    updateBulkReliefSettings,
};
