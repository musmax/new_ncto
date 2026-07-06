const { DataTypes } = require('sequelize');
const sequelizePaginate = require('sequelize-paginate');
const { sequelize } = require('../config/database');

const GrmIssue = sequelize.define(
  'grm_issue',
  {
    complainantId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'grm_complainants',
        key: 'id',
      },
    },
    title: {
      type: DataTypes.STRING,
      allowNull: false,
      trim: true,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    attachments: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: null,
      comment: 'Array of { title, url }',
    },
    status: {
      type: DataTypes.ENUM('open', 'closed', 'in-progress', 'deleted'),
      allowNull: false,
      defaultValue: 'open',
    },
    resolution_note: {
      type: DataTypes.TEXT,
      allowNull: true,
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
      { fields: ['complainantId'], name: 'idx_grm_issue_complainant' },
      { fields: ['status'], name: 'idx_grm_issue_status' },
      { fields: ['createdBy'], name: 'idx_grm_issue_created_by' },
      { fields: ['createdAt'], name: 'idx_grm_issue_created_at' },
      { fields: ['title'], name: 'idx_grm_issue_title' },
    ],
  }
);

sequelizePaginate.paginate(GrmIssue);

module.exports = { GrmIssue };
