const httpStatus = require('http-status');
const catchAsync = require('../utils/catchAsync');
const { notificationService } = require('../services');
const pick = require('../utils/pick');

/**
 * Get all notifications for the authenticated user
 */
const getAllNotifications = catchAsync(async (req, res) => {
  const filter = pick(req.query, ['isRead']);
  const options = pick(req.query, ['page', 'paginate', 'sortBy', 'sortOrder']);
  const result = await notificationService.getAllNotifications(req.user.id, filter, options);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Notifications retrieved successfully',
    data: result,
  });
});

/**
 * Get notification by ID
 */
const fetchNotificationById = catchAsync(async (req, res) => {
  const notification = await notificationService.fetchNotificationById(req.params.notificationId, req.user.id);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Notification retrieved successfully',
    data: notification,
  });
});

/**
 * Mark multiple notifications as read
 */
const markNotificationsAsRead = catchAsync(async (req, res) => {
  const result = await notificationService.markNotificationsAsRead(req.body.notificationIds, req.user.id);
  res.status(httpStatus.OK).send({
    success: true,
    message: result.message,
    data: result,
  });
});

module.exports = {
  getAllNotifications,
  fetchNotificationById,
  markNotificationsAsRead,
};

