const { DataTypes } = require('sequelize');
const sequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const AccountantReview = sequelize.define('accountant_review', {
  verdict: {
    type: DataTypes.ENUM('approved', 'rejected'),
    allowNull: false,
  },
  type: {
    type: DataTypes.ENUM('internal', 'external'),
    allowNull: true,
  },
  reason: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  // userId: {
  //   type: DataTypes.INTEGER,
  //   allowNull: true,
  // },
  // reliefId: {
  //   type: DataTypes.INTEGER,
  //   allowNull: true,
  // },
  // reliefPaymentSchedulerId: {
  //   type: DataTypes.INTEGER,
  //   allowNull: true,
  // },
  // schedulerReviewerId: {
  //   type: DataTypes.INTEGER,
  //   allowNull: true,
  // },
});

sequelizePaginate.paginate(AccountantReview);

module.exports = { AccountantReview };


