const SequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

// Join table for RealBeneficiary <-> PaymentApproval (approved beneficiaries)
const RealReliefRequestPaymentApproved = sequelize.define(
  'real_relief_request_payment_approved',
  {},
  {
    paranoid: false,
  }
);

SequelizePaginate.paginate(RealReliefRequestPaymentApproved);

module.exports = { RealReliefRequestPaymentApproved };

