const { DataTypes } = require('sequelize');
const SequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const nctoInterventionBeneficiary = sequelize.define('ncto_intervention_beneficiary', {
  paidCycle: {type:DataTypes.INTEGER, defaultValue:0.0, allowNull:true},
  total_amount_paid: {type:DataTypes.FLOAT, defaultValue:0.0, allowNull:true}
}, {
  paranoid: true,
});

SequelizePaginate.paginate(nctoInterventionBeneficiary);

module.exports = { nctoInterventionBeneficiary };

