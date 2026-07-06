'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const exists = await queryInterface.describeTable('grm_issues').catch(() => null);
    if (exists) {
      return;
    }

    await queryInterface.createTable('grm_issues', {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },
      title: {
        type: Sequelize.STRING,
        allowNull: false,
      },
      description: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      attachments: {
        type: Sequelize.JSON,
        allowNull: true,
        defaultValue: null,
      },
      status: {
        type: Sequelize.ENUM('open', 'closed', 'in-progress', 'deleted'),
        allowNull: false,
        defaultValue: 'open',
      },
      createdBy: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: 'users',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      lastUpdatedBy: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: 'users',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      createdAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      updatedAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'),
      },
    });

    await queryInterface.addIndex('grm_issues', ['status'], { name: 'idx_grm_issue_status' });
    await queryInterface.addIndex('grm_issues', ['createdBy'], { name: 'idx_grm_issue_created_by' });
    await queryInterface.addIndex('grm_issues', ['createdAt'], { name: 'idx_grm_issue_created_at' });
    await queryInterface.addIndex('grm_issues', ['title'], { name: 'idx_grm_issue_title' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('grm_issues').catch(() => {});
  },
};
