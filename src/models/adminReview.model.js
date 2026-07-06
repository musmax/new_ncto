const { DataTypes } = require('sequelize');
const sequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const AdminReview = sequelize.define('review', {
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
});

sequelizePaginate.paginate(AdminReview);

module.exports = { AdminReview };


