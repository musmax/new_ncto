const { Sequelize } = require('sequelize');
const { sequelize: dbConfig } = require('./config');

exports.sequelize = new Sequelize(dbConfig.url, {
  // Add these options below
  pool: {
    max: 25,        // Allow up to 25 connections
    min: 0,
    acquire: 60000, // Wait 60 seconds before giving up (crucial for big files)
    idle: 10000
  },
  logging: false    // Keeps your console clean so you can see the speed
});