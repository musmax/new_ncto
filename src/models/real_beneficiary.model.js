const { DataTypes } = require('sequelize');
const sequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const RealBeneficiary = sequelize.define('real_beneficiary', {
  surname: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  firstName: {
    type: DataTypes.STRING,
    allowNull: true,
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
    allowNull: true,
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
  age: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  gender: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  nin: {
    type: DataTypes.STRING,
    allowNull: true
  },
  bvn: {
    type: DataTypes.STRING,
    allowNull: true
  },
  telephoneNo: {
    type: DataTypes.STRING,
    allowNull: true,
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
  bankCode: {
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
  communityOfOrigin: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  wardOfOrigin: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  legacyId: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  ninBvn: {
    type: DataTypes.STRING,
    allowNull: true,
    // unique: true,
  },
  ward_class: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  hAddress: {
    type: DataTypes.TEXT,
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
  hasBeenVerified: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
    allowNull: true,
  },
  accountBalance: {
    type: DataTypes.FLOAT,
    allowNull: true,
    defaultValue: 0.00,
  },
  isDueForPayment: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  isDueForPaymentCheck: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  tag: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  // userId: {
  //   type: DataTypes.INTEGER,
  //   allowNull: true,
  //   references: {
  //     model: 'users',
  //     key: 'id',
  //   },
  // },
  // paidCycle: {type:DataTypes.INTEGER, defaultValue:0.0, allowNull:true},
  // total_amount_paid: {type:DataTypes.FLOAT, defaultValue:0.0, allowNull:true}
},
{
  // Add this block here:
  indexes: [
    {
      unique: true,
      fields: ['accountNo', 'bankName']
    }
  ]
}
);

sequelizePaginate.paginate(RealBeneficiary);

module.exports = { RealBeneficiary };


