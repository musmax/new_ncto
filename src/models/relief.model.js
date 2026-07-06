const { DataTypes } = require('sequelize');
const SequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const Relief = sequelize.define('relief', {
  title: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  payment_authorization_type: {
    type: DataTypes.ENUM('manual', 'automated'),
    allowNull: true,
  },
  ncto_approval_status: {
    type: DataTypes.ENUM('pending', 'approved', 'rejected'),
    defaultValue: 'pending',
  },
  is_due_for_ncto_approval: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  number_of_cycle_paid: {
    type: DataTypes.INTEGER, 
    defaultValue: 0,
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true,
    },
    reasonForSuspension: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM(
        'draft', 'pending-approval', 
        'pending', 'under-review', 'approved', 
        'rejected', 'suspended', 'archived', 'cancelled', 
        'can-be-paid', 'cannot-be-paid', 'awaiting-payment-approval',
        // 'ncto-approved', 'ncto-rejected', 'awaiting-ncto-approval'
      ),
    defaultValue: 'draft',
    allowNull: false,
  },
  amount: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
    defaultValue: 0,
  },
  paymentMethod: {
    type: DataTypes.ENUM('cash', 'kind'),
    // allowNull: false,
  },
  paymentMechanism: {
    // e.g. bank-transfer, mobile-money, voucher, etc.
    type: DataTypes.STRING,
    allowNull: true,
  },
  currency: {
    type: DataTypes.STRING,
    allowNull: true,
    defaultValue: null,
    references: {
      model: 'currencies',
      key: 'code',
    },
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
    allowNull: true,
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
    // allowNull: false,
  },
  stateIndicator: {
    type: DataTypes.ENUM('origin', 'residence'),
    allowNull: true,
  },
  createdBy: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  organizationId: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  totalBeneficiaries: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  numberOfPaymentCycles: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  disbursement_conditions: {
    type: DataTypes.JSON,
    allowNull: true,
  },
  state_criterium: {
    type: DataTypes.JSON,
    allowNull: true,
  },
});

SequelizePaginate.paginate(Relief);

module.exports = { Relief };
