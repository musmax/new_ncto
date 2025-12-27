const { DataTypes } = require('sequelize');
const sequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const ReliefQuota = sequelize.define('relief_quota', {
  quota: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  stateId: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  reliefId: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
});

sequelizePaginate.paginate(ReliefQuota);

module.exports = { ReliefQuota };


