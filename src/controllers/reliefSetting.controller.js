const httpStatus = require('http-status');
const catchAsync = require('../utils/catchAsync');
const { reliefSettingService } = require('../services');

const getReliefSettings = catchAsync(async (req, res) => {
    const { reliefId } = req.params;
    const settings = await reliefSettingService.getReliefSettings(reliefId);
    res.status(httpStatus.OK).send(settings);
});

const updateReliefSettings = catchAsync(async (req, res) => {
    const { reliefId } = req.params;
    // Support bulk update if body is an object of key-values
    await reliefSettingService.updateBulkReliefSettings(reliefId, req.body);
    const updatedSettings = await reliefSettingService.getReliefSettings(reliefId);
    res.status(httpStatus.OK).send(updatedSettings);
});

module.exports = {
    getReliefSettings,
    updateReliefSettings,
};
