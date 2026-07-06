const httpStatus = require('http-status');
const catchAsync = require('../utils/catchAsync');
const reliefDashboardService = require('../services/reliefDashboard.service');

const getReliefDashboardStats = catchAsync(async (req, res) => {
    const { zone, month, year } = req.query;
    const stats = await reliefDashboardService.getReliefDashboardStats(req.params.reliefId, { zone, month, year });
    res.status(httpStatus.OK).send({
        success: true,
        message: 'Relief dashboard statistics fetched successfully',
        data: stats,
    });
});

module.exports = {
    getReliefDashboardStats,
};
