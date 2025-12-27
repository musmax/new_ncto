const { DataTypes } = require('sequelize');
const SequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const Region = sequelize.define(
  'region',
  {
    title: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    acronym: {
      type: DataTypes.STRING,
      allowNull: true,
    },
  },
  {
    paranoid: true,
  }
);

SequelizePaginate.paginate(Region);

module.exports = { Region };


