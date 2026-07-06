const { DataTypes } = require('sequelize');
const sequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const InterventionBeneficiary = sequelize.define('intervention_beneficiary', {
  paidCycle: { type: DataTypes.INTEGER, defaultValue: 0.0, allowNull: true },
  total_amount_paid: { type: DataTypes.FLOAT, defaultValue: 0.0, allowNull: true },
}, {
  paranoid: true,
});

sequelizePaginate.paginate(InterventionBeneficiary);

module.exports = { InterventionBeneficiary };
