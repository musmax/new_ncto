const { DataTypes } = require('sequelize');
const SequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const ReliefRequestPaymentApproved = sequelize.define(
  'relief_request_payment_approved',
  {
  },
  {
    // Join table; do not assume `deletedAt` exists in DB
    paranoid: false,
  }
);

SequelizePaginate.paginate(ReliefRequestPaymentApproved);

module.exports = { ReliefRequestPaymentApproved };


