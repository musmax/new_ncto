const httpStatus = require('http-status');
const { Op } = require('sequelize');
const { Notification } = require('../models/notification.model');
const ApiError = require('../utils/ApiError');
const { buildWhereCondition } = require('../utils/FilterSort');
const pick = require('../utils/pick');

/**
 * Get all notifications for a user
 * @param {number} userId - User ID
 * @param {Object} filter - Filter options (isRead, etc.)
 * @param {Object} options - Pagination and sorting options
 * @returns {Promise<Object>} Paginated notifications
 */
const getAllNotifications = async (userId, filter = {}, options = {}) => {
  const where = {
    userId,
    ...buildWhereCondition(filter, ['isRead']),
  };

  const { docs, pages, total } = await Notification.paginate({
    where,
    page: options.page || 1,
    paginate: options.paginate || 25,
    order: [[options.sortBy || 'createdAt', options.sortOrder || 'DESC']],
  });

  return {
    notifications: docs,
    pagination: {
      limit: options.paginate || 25,
      page: options.page || 1,
      totalResults: total,
      totalPages: pages,
    },
  };
};

/**
 * Get notification by ID
 * @param {number} notificationId - Notification ID
 * @param {number} userId - User ID (to verify ownership)
 * @returns {Promise<Notification>} Notification object
 */
const fetchNotificationById = async (notificationId, userId) => {
  const notification = await Notification.findOne({
    where: {
      id: notificationId,
      userId, // Ensure the notification belongs to the user
    },
  });

  if (!notification) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Notification not found');
  }

  return notification;
};

/**
 * Mark multiple notifications as read
 * @param {Array<number>} notificationIds - Array of notification IDs
 * @param {number} userId - User ID (to verify ownership)
 * @returns {Promise<Object>} Update result
 */
const markNotificationsAsRead = async (notificationIds, userId) => {
  if (!Array.isArray(notificationIds) || notificationIds.length === 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Notification IDs array is required and cannot be empty');
  }

  // Verify all notifications belong to the user and are currently unread
  const notifications = await Notification.findAll({
    where: {
      id: { [Op.in]: notificationIds },
      userId,
      isRead: false, // Only update unread notifications
    },
  });

  if (notifications.length === 0) {
    return {
      updated: 0,
      message: 'No unread notifications found to update',
    };
  }

  // Update all found notifications to read
  const updatedCount = await Notification.update(
    { isRead: true },
    {
      where: {
        id: { [Op.in]: notifications.map(n => n.id) },
        userId,
        isRead: false,
      },
    }
  );

  return {
    updated: updatedCount[0] || notifications.length,
    message: `Successfully marked ${updatedCount[0] || notifications.length} notification(s) as read`,
  };
};

/**
 * Send an in-app notification
 * @param {number} userId - ID of the user to notify
 * @param {string} content - Message content
 * @param {string} url - Optional link
 * @param {Object} metadata - Optional JSON metadata
 * @returns {Promise<Notification>}
 */
const sendNotification = async (userId, content, url = null, metadata = null) => {
  return Notification.create({
    userId,
    content,
    url,
    metadata,
    isRead: false,
  });
};

module.exports = {
  getAllNotifications,
  fetchNotificationById,
  markNotificationsAsRead,
  sendNotification,
};

