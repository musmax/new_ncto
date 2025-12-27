const { DataTypes, Op } = require('sequelize');
const SequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const Category = sequelize.define(
  'category',
  {
    name: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    description: {
      type: DataTypes.STRING,
    },
    url: {
      type: DataTypes.STRING,
    },
    type: {
      type: DataTypes.ENUM('product'),
    },
  },
  {
    paranoid: true,
  }
);

SequelizePaginate.paginate(Category);
module.exports = { Category };
