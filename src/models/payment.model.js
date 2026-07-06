const { DataTypes } = require('sequelize');
const sequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const Payment = sequelize.define('payment', {
  reliefId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'reliefs',
      key: 'id',
    },
  },
  beneficiaryId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'beneficiaries',
      key: 'id',
    },
  },
  paymentIdentifier: {
    type: DataTypes.STRING,
    // allowNull: false,
  },
  batchRef: {
    type: DataTypes.STRING,
    // allowNull: false,
  },
  reliefPaymentSchedulerId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: 'relief_payment_schedulers',
      key: 'id',
    },
  },
  stateId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: 'states',
      key: 'id',
    },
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
  totalExpectedPaymentCycle: {
    type: DataTypes.INTEGER,
    allowNull: true,
    comment: 'Total number of payment cycles expected. Null for one-time payments, number for recurrent payments.',
  },
  paidPaymentCycle: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
    allowNull: false,
    comment: 'Number of payment cycles that have been successfully paid.',
  },
  remainingExpectedPayment: {
    type: DataTypes.INTEGER,
    allowNull: true,
    comment: 'Remaining payment cycles (totalExpectedPaymentCycle - paidPaymentCycle). Calculated field.',
  },
  idempotencyKey: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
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
}, {
  indexes: [
    // Critical unique constraint - prevents duplicate payments per scheduler
    {
      unique: true,
      fields: ['reliefId', 'beneficiaryId', 'reliefPaymentSchedulerId'],
      name: 'unique_relief_beneficiary_scheduler_payment',
    },
    // Performance indexes
    {
      fields: ['status', 'reliefId'],
      name: 'idx_payment_status_relief',
    },
    {
      fields: ['idempotencyKey'],
      name: 'idx_payment_idempotency',
    },
    {
      fields: ['reference'],
      name: 'idx_payment_reference',
    },
    {
      fields: ['beneficiaryId'],
      name: 'idx_payment_beneficiary',
    },
  ],
});

sequelizePaginate.paginate(Payment);

module.exports = { Payment };

