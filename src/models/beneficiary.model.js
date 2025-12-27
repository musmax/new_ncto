const { DataTypes } = require('sequelize');
const sequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const Beneficiary = sequelize.define('beneficiary', {
  surname: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  firstName: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  otherName: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  fullName: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  address: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  dob: {
    type: DataTypes.DATEONLY,
    allowNull: false,
  },
  sex: {
    type: DataTypes.ENUM('male', 'female'),
    allowNull: true,
  },
  relationship: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  nidhh: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  nin: {
    type: DataTypes.STRING,
    allowNull: true,
    unique: true,
  },
  bvn: {
    type: DataTypes.STRING,
    allowNull: true,
    unique: true,
  },
  telephoneNo: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  bankName: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  accountName: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  accountNo: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  stateOfOrigin: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  cityOfOrigin: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  stateOfResidence: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  cityOfResidence: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  householdName: {
    type: DataTypes.STRING,
    allowNull: true,
  },

  maritalStatus: {
    type: DataTypes.ENUM('single', 'married', 'widowed', 'divorced'),
    allowNull: true,
  },
  
  householdSize: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  
  occupation: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  
  incomeLevel: {
    type: DataTypes.ENUM('none', 'low', 'medium', 'high'),
    allowNull: true,
  },
  
  religion: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  
});

sequelizePaginate.paginate(Beneficiary);

module.exports = { Beneficiary };


