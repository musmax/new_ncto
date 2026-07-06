const { DataTypes } = require('sequelize');
const sequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const PaymentApproval = sequelize.define('payment_approval', {
  reasonGivenForRequestingPaymentApproval: {
    type: DataTypes.STRING,
  },
  reasonGivenForApprovingOrRejectingPaymentApproval: {
    type: DataTypes.STRING,
  },
  status: {
    type: DataTypes.ENUM('pending', 'approved', 'rejected'),
    defaultValue: 'pending',
    allowNull: false,
  },
  documentation: {
    type: DataTypes.JSON,
  },
  title: {
    type: DataTypes.STRING,
  },
  payment_cycle: {
    type: DataTypes.INTEGER,
  },
  /** Payment cohort from tag upload (e.g. worldbank-001). Used when resolving beneficiaries. */
  tag: {
    type: DataTypes.STRING(128),
    allowNull: true,
  },
  hasScheduledGenerated: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  isDeleted: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
});

sequelizePaginate.paginate(PaymentApproval);

module.exports = { PaymentApproval };
