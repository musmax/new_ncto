const { DataTypes } = require('sequelize');
const SequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const Organisation = sequelize.define(
  'organisation',
  {
    name: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    logo: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    website: {
      type: DataTypes.STRING,
      allowNull: true,
      validate: {
        isUrl: true,
      },
    },
    industry: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    size: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    address: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    phone: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    email: {
      type: DataTypes.STRING,
      allowNull: true,
      validate: {
        isEmail: true,
      },
    },

    cac_reg_no: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    tin_no: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
    },
    
    isDefault: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    bankName: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    accountNo: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    accountName: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    remita_username: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    remita_password: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    remitaBankCode: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'Remita bank code for the organisation bank',
    },
    hasPendingReliefAwaitingNctoApproval: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
  },
  {
    paranoid: true,
  }
);

SequelizePaginate.paginate(Organisation);

module.exports = { Organisation };
