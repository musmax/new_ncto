const { DataTypes } = require('sequelize');
const sequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const Review = sequelize.define('review', {
  verdict: {
    type: DataTypes.ENUM('approved', 'rejected'),
    allowNull: false,
  },
  reason: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  userId: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  reliefId: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
});

sequelizePaginate.paginate(Review);

module.exports = { Review };


