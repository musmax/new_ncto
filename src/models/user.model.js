const validator = require('validator');
const sequelizePaginate = require('sequelize-paginate');
const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const User = sequelize.define('user', {
  firstName: {
    type: DataTypes.STRING,
    allowNull: false,
    trim: true,
  },
  hasChangedPassword: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  organisationOwned: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  lastName: {
    type: DataTypes.STRING,
    allowNull: false,
    trim: true,
  },
  username: {
    type: DataTypes.STRING,
    unique: true,
  },
  email: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
    trim: true,
    lowercase: true,
    validate(value) {
      if (!validator.isEmail(value)) {
        throw new Error('Invalid email');
      }
    },
  },
  password: {
    type: DataTypes.STRING,
    allowNull: false,
    trim: true,
    minlength: 8,
    validate(value) {
      if (!value.match(/\d/) || !value.match(/[a-zA-Z]/)) {
        throw new Error('Password must contain at least one letter and one number');
      }
    },
  },
  profileImage: {
    type: DataTypes.STRING,
    trim: true,
  },
  isEmailVerified: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  userType: {
    type: DataTypes.ENUM('admin', 'user', 'ncto', 'client'),
    defaultValue: 'user',
  },
  phoneNumber: {
    type: DataTypes.STRING,
    trim: true,
  },
  nin: {
    type: DataTypes.STRING,
    allowNull: true,
    unique: true,
    trim: true,
    validate(value) {
      if (value && !/^\d{11}$/.test(value)) {
        throw new Error('NIN must be exactly 11 digits');
      }
    },
  },
  bvn: {
    type: DataTypes.STRING,
    allowNull: true,
    unique: true,
    trim: true,
    validate(value) {
      if (value && !/^\d{11}$/.test(value)) {
        throw new Error('BVN must be exactly 11 digits');
      }
    },
  },
  stateOfOrigin: {
    type: DataTypes.STRING,
    allowNull: true,
    trim: true,
  },
  stateId: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  cityId: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  gender: {
    type: DataTypes.ENUM('male', 'female'),
    allowNull: true,
  },
  maritalStatus: {
    type: DataTypes.ENUM('single', 'married', 'divorced', 'widowed'),
    allowNull: true,
  },
  occupation: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  nationality: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  religion: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  educationLevel: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  employmentStatus: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  incomeLevel: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  creditScore: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  creditHistory: {
    type: DataTypes.JSON,
    allowNull: true,
  },
  creditUtilization: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  creditUtilizationRate: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  creditUtilizationRate: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  dateOfBirth: {
    type: DataTypes.DATEONLY,
    allowNull: true,
  },
  lastLogin: {
    type: DataTypes.DATE,
  },
  isDeleted: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  accountNumber: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  bankName: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  bankCode: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  bankAccountType: {
    type: DataTypes.ENUM('savings', 'current'),
    allowNull: true,
  },
  departmentId: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  organizationId: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  balance: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
    defaultValue: 0,
  },
});

sequelizePaginate.paginate(User);

module.exports = { User };
