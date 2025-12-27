const { DataTypes } = require('sequelize');
const SequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const ReliefSponsor = sequelize.define(
  'relief_sponsor',
  {
    title: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    logo: {
      // URL or path to sponsor logo
      type: DataTypes.STRING,
      allowNull: true,
    },
  },
  {
    paranoid: true,
  }
);

SequelizePaginate.paginate(ReliefSponsor);

module.exports = { ReliefSponsor };


