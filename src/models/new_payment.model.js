const { DataTypes } = require('sequelize');
const sequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const NewPayment = sequelize.define('new_payment', {
  NewPaymentIdentifier: {
    type: DataTypes.STRING,
  },
  paymentIdentifier: {
    type: DataTypes.STRING,
  },
  batchRef: {
    type: DataTypes.STRING,
  },
  amount: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
  },
  currency: {
    type: DataTypes.STRING,
    allowNull: true,
    defaultValue: 'NGN',
  },
  status: {
    type: DataTypes.ENUM('pending', 'processing', 'success', 'failed', 'initiated'),
    defaultValue: 'initiated',
    allowNull: false,
  },
  reference: {
    type: DataTypes.STRING,
    allowNull: true,
    unique: true,
  },
  totalExpectedNewPaymentCycle: {
    type: DataTypes.INTEGER,
    allowNull: true,
    comment: 'Total number of NewPayment cycles expected. Null for one-time NewPayments, number for recurrent NewPayments.',
  },
  paidNewPaymentCycle: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
    allowNull: true,
    comment: 'Number of NewPayment cycles that have been successfully paid.',
  },
  remainingExpectedNewPayment: {
    type: DataTypes.INTEGER,
    allowNull: true,
    comment: 'Remaining NewPayment cycles (totalExpectedNewPaymentCycle - paidNewPaymentCycle). Calculated field.',
  },
  totalExpectedPaymentCycle: {
    type: DataTypes.INTEGER,
    allowNull: true,
    comment: 'Total number of NewPayment cycles expected. Null for one-time NewPayments, number for recurrent NewPayments.',
  },
  paidPaymentCycle: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
    allowNull: true,
    comment: 'Number of NewPayment cycles that have been successfully paid.',
  },
  remainingExpectedPayment: {
    type: DataTypes.INTEGER,
    allowNull: true,
    comment: 'Remaining NewPayment cycles (totalExpectedNewPaymentCycle - paidNewPaymentCycle). Calculated field.',
  },
  failureReason: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  processedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  retryCount: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
    allowNull: false,
  },
  metadata: {
    type: DataTypes.JSON,
    allowNull: true,
  },
  payment_cycle: {
    type: DataTypes.INTEGER
  },
  realBeneficiaryId: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  authorizationId: {
    type: DataTypes.STRING,
  }
}
);

sequelizePaginate.paginate(NewPayment);

module.exports = { NewPayment };

