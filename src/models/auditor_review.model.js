const { DataTypes } = require('sequelize');
const sequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const AuditorReview = sequelize.define('auditor_review', {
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
  // schedulerAuditorReviewerId: {
  //   type: DataTypes.INTEGER,
  //   allowNull: true,
  // },
});

sequelizePaginate.paginate(AuditorReview);

module.exports = { AuditorReview };


