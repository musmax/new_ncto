'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const complainantsExists = await queryInterface.describeTable('grm_complainants').catch(() => null);
    if (!complainantsExists) {
      await queryInterface.createTable('grm_complainants', {
        id: {
          type: Sequelize.INTEGER,
          primaryKey: true,
          autoIncrement: true,
          allowNull: false,
        },
        issue_tracker_id: {
          type: Sequelize.STRING(32),
          allowNull: false,
          unique: true,
        },
        complainant_name: {
          type: Sequelize.STRING,
          allowNull: false,
        },
        complainant_email: {
          type: Sequelize.STRING,
          allowNull: true,
        },
        nidhh: {
          type: Sequelize.STRING,
          allowNull: true,
        },
        createdBy: {
          type: Sequelize.INTEGER,
          allowNull: false,
          references: { model: 'users', key: 'id' },
          onUpdate: 'CASCADE',
          onDelete: 'RESTRICT',
        },
        lastUpdatedBy: {
          type: Sequelize.INTEGER,
          allowNull: false,
          references: { model: 'users', key: 'id' },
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

      await queryInterface.addIndex('grm_complainants', ['issue_tracker_id'], {
        unique: true,
        name: 'idx_grm_complainant_tracker',
      });
      await queryInterface.addIndex('grm_complainants', ['complainant_name'], {
        name: 'idx_grm_complainant_name',
      });
      await queryInterface.addIndex('grm_complainants', ['nidhh'], { name: 'idx_grm_complainant_nidhh' });
      await queryInterface.addIndex('grm_complainants', ['complainant_email'], {
        name: 'idx_grm_complainant_email',
      });
    }

    const issuesDesc = await queryInterface.describeTable('grm_issues').catch(() => null);
    if (!issuesDesc) {
      return;
    }

    if (!issuesDesc.complainantId) {
      await queryInterface.addColumn('grm_issues', 'complainantId', {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'grm_complainants', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      });
      await queryInterface.addIndex('grm_issues', ['complainantId'], { name: 'idx_grm_issue_complainant' });
    }

    if (!issuesDesc.resolution_note) {
      await queryInterface.addColumn('grm_issues', 'resolution_note', {
        type: Sequelize.TEXT,
        allowNull: true,
      });
    }
  },

  async down(queryInterface) {
    const issuesDesc = await queryInterface.describeTable('grm_issues').catch(() => null);
    if (issuesDesc?.resolution_note) {
      await queryInterface.removeColumn('grm_issues', 'resolution_note');
    }
    if (issuesDesc?.complainantId) {
      await queryInterface.removeColumn('grm_issues', 'complainantId');
    }
    await queryInterface.dropTable('grm_complainants').catch(() => {});
  },
};
