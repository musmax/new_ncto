const { DataTypes } = require('sequelize');
const sequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const PublicConstant = sequelize.define('public_constant', {
  name: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  class: {
    type: DataTypes.STRING,
  },
});

sequelizePaginate.paginate(PublicConstant);

module.exports = { PublicConstant };
