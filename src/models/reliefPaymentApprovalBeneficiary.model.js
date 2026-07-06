const { DataTypes } = require('sequelize');
const SequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const ReliefPaymentApprovalBeneficiary = sequelize.define(
  'relief_payment_approval_beneficiary',
  {
    beneficiaryId: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      field: 'beneficiary_id',
    },
    paymentApprovalId: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      field: 'payment_approval_id',
    },
  },
  {
    paranoid: true,
  }
);

SequelizePaginate.paginate(ReliefPaymentApprovalBeneficiary);

module.exports = { ReliefPaymentApprovalBeneficiary };


