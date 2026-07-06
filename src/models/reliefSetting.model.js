const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const ReliefSetting = sequelize.define('relief_setting', {
    reliefId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
            model: 'reliefs',
            key: 'id',
        },
    },
    key: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    value: {
        type: DataTypes.TEXT, // Using TEXT to store JSON or strings
        allowNull: true,
    },
}, {
    indexes: [
        {
            unique: true,
            fields: ['reliefId', 'key'],
        },
    ],
});

module.exports = { ReliefSetting };
