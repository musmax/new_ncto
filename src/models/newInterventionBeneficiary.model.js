const { DataTypes } = require('sequelize');
const SequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const NewInterventionBeneficiary = sequelize.define('new_intervention_beneficiary', {
  paidCycle: {type:DataTypes.INTEGER, defaultValue:0.0, allowNull:true},
  total_amount_paid: {type:DataTypes.FLOAT, defaultValue:0.0, allowNull:true}
}, {
  paranoid: true,
});

SequelizePaginate.paginate(NewInterventionBeneficiary);

module.exports = { NewInterventionBeneficiary };

