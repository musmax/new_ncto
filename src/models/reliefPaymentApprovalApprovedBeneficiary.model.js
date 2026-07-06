const { DataTypes } = require('sequelize');
const SequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const ReliefPaymentApprovalApprovedBeneficiary = sequelize.define(
  'relief_payment_approval_approved_beneficiary',
  {
  },
  {
    paranoid: true,
  }
);

SequelizePaginate.paginate(ReliefPaymentApprovalApprovedBeneficiary);

module.exports = { ReliefPaymentApprovalApprovedBeneficiary };


