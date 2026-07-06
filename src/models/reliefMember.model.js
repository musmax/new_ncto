const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const ReliefMember = sequelize.define('relief_member', {
    reliefId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
            model: 'reliefs',
            key: 'id',
        },
    },
    userId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
            model: 'users',
            key: 'id',
        },
    },
    reliefRoleId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
            model: 'relief_roles',
            key: 'id',
        },
    },
});

module.exports = { ReliefMember };
