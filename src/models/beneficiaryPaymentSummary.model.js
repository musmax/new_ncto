const { DataTypes } = require('sequelize');
const sequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const BeneficiaryPaymentSummary = sequelize.define('beneficiary_payment_summary', {
  beneficiaryId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: 'beneficiaries',
      key: 'id',
    },
  },
  realBeneficiaryId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: 'real_beneficiaries',
      key: 'id',
    },
  },
  reliefId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'reliefs',
      key: 'id',
    },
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
}, {
  // Indexes are created/updated via migrations (e.g. 20260418120000-beneficiary-payment-summary-real-beneficiary.js).
  // Defining them here breaks `sequelize.sync({ alter: true })` with duplicate / conflicting ADD INDEX errors.
  indexes: [],
});

// Hook to automatically calculate remainingExpectedPayment before save
BeneficiaryPaymentSummary.addHook('beforeSave', (summary) => {
  if (summary.totalExpectedPaymentCycle !== null && summary.totalExpectedPaymentCycle !== undefined) {
    summary.remainingExpectedPayment = summary.totalExpectedPaymentCycle - (summary.paidPaymentCycle || 0);
  } else {
    summary.remainingExpectedPayment = null;
  }
});

sequelizePaginate.paginate(BeneficiaryPaymentSummary);

module.exports = { BeneficiaryPaymentSummary };

