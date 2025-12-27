const { DataTypes } = require('sequelize');
const sequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const City = sequelize.define('city', {
  name: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  code: {
    type: DataTypes.STRING,
  },
});

sequelizePaginate.paginate(City);

module.exports = { City };
