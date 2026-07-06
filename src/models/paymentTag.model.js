const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

/**
 * Registered payment cohort tag per relief (one upload per reliefId + tag).
 */
const PaymentTag = sequelize.define(
  'payment_tag',
  {
    reliefId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    tag: {
      type: DataTypes.STRING(128),
      allowNull: false,
    },
    jobId: {
      type: DataTypes.STRING(64),
      allowNull: true,
    },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM('queued', 'active', 'completed', 'failed'),
      defaultValue: 'queued',
    },
    fileName: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    summary: {
      type: DataTypes.JSON,
      allowNull: true,
    },
    error: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    indexes: [
      {
        unique: true,
        name: 'payment_tags_relief_tag_unique',
        fields: ['reliefId', 'tag'],
      },
      {
        fields: ['reliefId'],
      },
    ],
  }
);

module.exports = { PaymentTag };
