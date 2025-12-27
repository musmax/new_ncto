const { DataTypes } = require('sequelize');
const SequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const Relief = sequelize.define('relief', {
  title: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  status: {
    type: DataTypes.ENUM('pending', 'under-review', 'approved'),
    defaultValue: 'under-review',
    allowNull: false,
  },
  amount: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
    defaultValue: 0,
  },
  paymentMethod: {
    type: DataTypes.ENUM('cash', 'kind'),
    allowNull: false,
  },
  paymentMechanism: {
    // e.g. bank-transfer, mobile-money, voucher, etc.
    type: DataTypes.STRING,
    allowNull: true,
  },
  currency: {
    type: DataTypes.STRING,
    allowNull: false,
    defaultValue: 'NGN',
  },
  amountPerBenefactor: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: true,
  },
  paymentCycle: {
    // e.g. monthly, weekly, quarterly, etc.
    type: DataTypes.ENUM('monthly', 'weekly', 'quarterly'),
    allowNull: true,
  },
  paymentType: {
    type: DataTypes.ENUM('recurrent', 'one-time'),
    allowNull: false,
  },
  startDate: {
    type: DataTypes.DATEONLY,
    allowNull: true,
  },
  endDate: {
    type: DataTypes.DATEONLY,
    allowNull: true,
  },
  payment_rate: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
  },
  stateIndicator: {
    type: DataTypes.ENUM('origin', 'residence'),
    allowNull: false,
  },
});

SequelizePaginate.paginate(Relief);

module.exports = { Relief };


