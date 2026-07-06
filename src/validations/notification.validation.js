const Joi = require('joi');

const getAllNotifications = {
  query: Joi.object().keys({
    isRead: Joi.boolean(),
    page: Joi.number().integer().min(1),
    paginate: Joi.number().integer().min(1).max(100),
    sortBy: Joi.string(),
    sortOrder: Joi.string().valid('ASC', 'DESC'),
  }),
};

const fetchNotificationById = {
  params: Joi.object().keys({
    notificationId: Joi.number().integer().required(),
  }),
};

const markNotificationsAsRead = {
  body: Joi.object().keys({
    notificationIds: Joi.array().items(Joi.number().integer()).min(1).required(),
  }),
};

module.exports = {
  getAllNotifications,
  fetchNotificationById,
  markNotificationsAsRead,
};

