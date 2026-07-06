const httpStatus = require('http-status');
const catchAsync = require('../utils/catchAsync');
const { adminDashboardService } = require('../services');

const getAdminDashboardStats = catchAsync(async (req, res) => {
    const { zone, month, year } = req.query;
    const stats = await adminDashboardService.getAdminDashboardStats({ zone, month, year });
    res.status(httpStatus.OK).send({
        success: true,
        message: 'Admin dashboard statistics fetched successfully',
        data: stats,
    });
});

module.exports = {
    getAdminDashboardStats,
};
