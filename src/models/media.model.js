const sequelizePaginate = require('sequelize-paginate');
const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Media = sequelize.define('media', {
  url: {
    type: DataTypes.STRING,
  },
  publicId: {
    type: DataTypes.STRING,
  },
  type: {
    type: DataTypes.STRING,
  },
  title: {
    type: DataTypes.STRING,
  },
  userId: {
    type: DataTypes.INTEGER,
  },
});

sequelizePaginate.paginate(Media);

module.exports = { Media };
