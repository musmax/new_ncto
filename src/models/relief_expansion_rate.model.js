const { DataTypes } = require('sequelize');
const sequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const ReliefExpansionRate = sequelize.define('relief_expansion_rate', {
  newAmount: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  paymentMethod: {
    type: DataTypes.ENUM('cash', 'kind'),
    // allowNull: false,
  },
  newAmountPerBenefactor: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  effectiveDate: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  conditions: {
    type: DataTypes.JSON,
    allowNull: true,
  },
  totalBeneficiaries: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  status: {
    type: DataTypes.ENUM('draft', 'pending-approval', 'pending', 'under-review', 'approved', 'rejected'),
    defaultValue: 'under-review',
    // allowNull: false,
  },
  reasonForRejection: {
    type: DataTypes.STRING,
    allowNull: true,
  },
});

sequelizePaginate.paginate(ReliefExpansionRate);

module.exports = { ReliefExpansionRate };


