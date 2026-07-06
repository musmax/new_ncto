const { DataTypes } = require('sequelize');
const SequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const ReliefRequestPayment = sequelize.define(
  'relief_request_payment',
  {
  },
  {
    // Join table; do not assume `deletedAt` exists in DB
    paranoid: false,
  }
);

SequelizePaginate.paginate(ReliefRequestPayment);

module.exports = { ReliefRequestPayment };


