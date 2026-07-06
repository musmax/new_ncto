const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const ReliefRole = sequelize.define('relief_role', {
    reliefId: {
        type: DataTypes.INTEGER,
        allowNull: true, // Nullable for Global Default Roles
        references: {
            model: 'reliefs',
            key: 'id',
        },
    },
    name: {
        type: DataTypes.STRING,
        allowNull: false,
        trim: true,
    },
    description: {
        type: DataTypes.STRING,
        allowNull: true,
        trim: true,
    },
    isSystem: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
    },
    createdBy: {
        type: DataTypes.INTEGER,
        allowNull: true,
        references: {
            model: 'users',
            key: 'id',
        },
    },
});

module.exports = { ReliefRole };
