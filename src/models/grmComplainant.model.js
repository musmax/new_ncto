const { DataTypes } = require('sequelize');
const sequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const GrmComplainant = sequelize.define(
  'grm_complainant',
  {
    issue_tracker_id: {
      type: DataTypes.STRING(32),
      allowNull: false,
      unique: true,
      comment: 'Public tracker ID given to complainant for return visits',
    },
    complainant_name: {
      type: DataTypes.STRING,
      allowNull: false,
      trim: true,
    },
    complainant_email: {
      type: DataTypes.STRING,
      allowNull: true,
      trim: true,
      lowercase: true,
    },
    nidhh: {
      type: DataTypes.STRING,
      allowNull: true,
      trim: true,
    },
    createdBy: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    lastUpdatedBy: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
    },
  },
  {
    indexes: [
      { fields: ['issue_tracker_id'], unique: true, name: 'idx_grm_complainant_tracker' },
      { fields: ['complainant_name'], name: 'idx_grm_complainant_name' },
      { fields: ['nidhh'], name: 'idx_grm_complainant_nidhh' },
      { fields: ['complainant_email'], name: 'idx_grm_complainant_email' },
    ],
  }
);

sequelizePaginate.paginate(GrmComplainant);

module.exports = { GrmComplainant };
