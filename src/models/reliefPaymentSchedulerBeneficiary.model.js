const { DataTypes } = require('sequelize');
const SequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const ReliefPaymentSchedulerBeneficiary = sequelize.define(
  'relief_payment_scheduler_beneficiary',
  {
  },
  {
    paranoid: true,
  }
);

SequelizePaginate.paginate(ReliefPaymentSchedulerBeneficiary);

module.exports = { ReliefPaymentSchedulerBeneficiary };


