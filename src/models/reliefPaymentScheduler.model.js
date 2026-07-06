const { DataTypes } = require('sequelize');
const SequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const ReliefPaymentScheduler = sequelize.define(
  'relief_payment_scheduler',
  {
    authorizationId: {
      type: DataTypes.STRING,
    },
    batchRef: {
      type: DataTypes.STRING,
    },
    title: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    payment_cycle: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    amount_budgeted_for_payment: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: true,
    },
    isDefaultDocumentation: {
      type: DataTypes.BOOLEAN,
    },
    hasAuditorReview: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    hasAccountantReview: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    hasUndergoneFinalReview: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    hasPaymentInitialised: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    documentation: {
      type: DataTypes.JSON,
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM('approved', 'rejected', 'awaiting-approval', 'pending'),
      defaultValue: 'pending',
    },
    remita_status: {
      type: DataTypes.ENUM('pending', 'approved', 'rejected'),
      defaultValue: 'pending',
    },
    total_amount_paid_by_remita: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: true,
    },
    hasBeenViewAtleastOnce: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    viewCount: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    isDeleted: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    totalBeneficiaries: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    /** Rows on real_relief_request_payments for this scheduler run (set when job starts). */
    totalExpectedRecords: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    totalPushedToRemita: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    totalAcceptedByRemita: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    remitaFailureReason: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    systemFailureReason: {
      type: DataTypes.TEXT,
      allowNull: true,
    }
  },
  {
    paranoid: true,
  }
);

SequelizePaginate.paginate(ReliefPaymentScheduler);

module.exports = { ReliefPaymentScheduler };


