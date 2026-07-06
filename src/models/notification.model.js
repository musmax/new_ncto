const { DataTypes } = require('sequelize');
const sequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const Notification = sequelize.define('notification', {
  userId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'users',
      key: 'id',
    },
  },
  content: {
    type: DataTypes.TEXT,
    allowNull: false,
    comment: 'Notification message content',
  },
  url: {
    type: DataTypes.STRING,
    allowNull: true,
    comment: 'Optional URL to navigate to when notification is clicked',
  },
  metadata: {
    type: DataTypes.JSON,
    allowNull: true,
    comment: 'JSON metadata containing entity IDs and other contextual data',
  },
  isRead: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
    allowNull: false,
    comment: 'Whether the notification has been read by the user',
  },
}, {
  indexes: [
    // Performance indexes
    {
      fields: ['userId'],
      name: 'idx_notification_user',
    },
    {
      fields: ['isRead'],
      name: 'idx_notification_read',
    },
    {
      fields: ['userId', 'isRead'],
      name: 'idx_notification_user_read',
    },
    {
      fields: ['createdAt'],
      name: 'idx_notification_created',
    },
  ],
});

sequelizePaginate.paginate(Notification);

module.exports = { Notification };

