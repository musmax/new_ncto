const { DataTypes } = require('sequelize');
const SequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const Module = sequelize.define('module', {
  name: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  url: {
    type: DataTypes.STRING,
    allowNull: true,
  },
}, {
  paranoid: true,
});

SequelizePaginate.paginate(Module);

module.exports = { Module };

