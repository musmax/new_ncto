const SequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

// Join table for RealBeneficiary <-> PaymentApproval (requested beneficiaries)
// Keep paranoid=false because the underlying DB table may not have deletedAt.
const RealReliefRequestPayment = sequelize.define(
  'real_relief_request_payment',
  {},
  {
    paranoid: false,
  }
);

SequelizePaginate.paginate(RealReliefRequestPayment);

module.exports = { RealReliefRequestPayment };

