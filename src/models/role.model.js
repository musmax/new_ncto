const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Role = sequelize.define('role', {
  name: {
    type: DataTypes.STRING,
    allowNull: false,
    trim: true,
  },
  description: {
    type: DataTypes.STRING,
    allowNull: false,
    trim: true,
  },
  isSystem: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  type: {
    type: DataTypes.ENUM('system', 'relief', 'custom'),
    defaultValue: 'custom',
    allowNull: false,
  },
  organizationId: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
});

module.exports = { Role };
