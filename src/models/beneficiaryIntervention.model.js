const { DataTypes } = require('sequelize');
const sequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

// Snapshot table linking beneficiaries to a specific relief (intervention).
// NOTE: We intentionally avoid unique constraints on nin/bvn here because
// imports can contain duplicates/dirty values across interventions.
const BeneficiaryIntervention = sequelize.define(
  'beneficiary_intervention',
  {
    reliefId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'reliefs',
        key: 'id',
      },
    },
    beneficiaryId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'beneficiaries',
        key: 'id',
      },
    },
    surname: { type: DataTypes.STRING, allowNull: true },
    firstName: { type: DataTypes.STRING, allowNull: true },
    otherName: { type: DataTypes.STRING, allowNull: true },
    fullName: { type: DataTypes.STRING, allowNull: true },
    address: { type: DataTypes.TEXT, allowNull: true },
    haAddress: { type: DataTypes.TEXT, allowNull: true },
    dob: { type: DataTypes.DATEONLY, allowNull: true },
    age: { type: DataTypes.INTEGER, allowNull: true },
    sex: { type: DataTypes.ENUM('male', 'female'), allowNull: true },
    register: { type: DataTypes.STRING, allowNull: true },
    relationship: { type: DataTypes.STRING, allowNull: true },
    nidhh: { type: DataTypes.STRING, allowNull: true },
    nin: { type: DataTypes.STRING, allowNull: true },
    bvn: { type: DataTypes.STRING, allowNull: true },
    telephoneNo: { type: DataTypes.STRING, allowNull: true },
    bankName: { type: DataTypes.STRING, allowNull: true },
    accountName: { type: DataTypes.STRING, allowNull: true },
    accountNo: { type: DataTypes.STRING, allowNull: true },
    bankCode: { type: DataTypes.STRING, allowNull: true },
    stateOfOrigin: { type: DataTypes.STRING, allowNull: true },
    cityOfOrigin: { type: DataTypes.STRING, allowNull: true },
    stateOfResidence: { type: DataTypes.STRING, allowNull: true },
    cityOfResidence: { type: DataTypes.STRING, allowNull: true },
    householdName: { type: DataTypes.STRING, allowNull: true },
    community: { type: DataTypes.STRING, allowNull: true },
    ward: { type: DataTypes.STRING, allowNull: true },
    legacyId: { type: DataTypes.STRING, allowNull: true },
    maritalStatus: { type: DataTypes.ENUM('single', 'married', 'widowed', 'divorced'), allowNull: true },
    householdSize: { type: DataTypes.INTEGER, allowNull: true },
    occupation: { type: DataTypes.STRING, allowNull: true },
    incomeLevel: { type: DataTypes.ENUM('none', 'low', 'medium', 'high'), allowNull: true },
    religion: { type: DataTypes.STRING, allowNull: true },
    hasBeenVerified: { type: DataTypes.BOOLEAN, defaultValue: false },
    accountBalance: { type: DataTypes.FLOAT, defaultValue: 0.0 },
    paidCycle: {type:DataTypes.INTEGER, defaultValue:0.0, allowNull:true},
    total_amount_paid: {type:DataTypes.FLOAT, defaultValue:0.0, allowNull:true}
  },
  {
    tableName: 'beneficiary_interventions',
  }
);

sequelizePaginate.paginate(BeneficiaryIntervention);

module.exports = { BeneficiaryIntervention };

