const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const ReliefReliefSponsor = sequelize.define('relief_relief_sponsor', {
  reliefId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    primaryKey: true,
    references: {
      model: 'reliefs',
      key: 'id',
    },
  },
  reliefSponsorId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    primaryKey: true,
    references: {
      model: 'relief_sponsors',
      key: 'id',
    },
  },
  contributionAmount: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
    defaultValue: 0,
    comment: 'Amount contributed by this sponsor to this relief',
  },
  currency: {
    type: DataTypes.STRING,
    allowNull: false,
    defaultValue: 'NGN',
  },
}, {
  tableName: 'relief_relief_sponsors',
  timestamps: true,
});

module.exports = { ReliefReliefSponsor };

