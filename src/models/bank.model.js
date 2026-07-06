const { DataTypes } = require('sequelize');
const SequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const Bank = sequelize.define(
  'bank',
  {
    code: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
      comment: 'Remita bank code (e.g., "058" for GTBank)',
    },
    name: {
      type: DataTypes.STRING,
      allowNull: false,
      comment: 'Official bank name from Remita',
    },
    normalizedName: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'Normalized name for matching (lowercase, no special chars)',
    },
    aliases: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: [],
      comment: 'Array of alternative bank names for matching',
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      comment: 'Whether the bank is currently active in Remita',
    },
    lastSyncedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      comment: 'Last time bank data was synced from Remita',
    },
  },
  {
    paranoid: true,
    indexes: [
      {
        unique: true,
        fields: ['code'],
      },
      {
        fields: ['normalizedName'],
      },
      {
        fields: ['isActive'],
      },
    ],
  }
);

SequelizePaginate.paginate(Bank);

module.exports = { Bank };

