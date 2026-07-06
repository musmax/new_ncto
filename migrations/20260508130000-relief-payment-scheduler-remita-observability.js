'use strict';

/**
 * Scheduler observability for bulk initiation (counts, batch ref, Remita vs system errors).
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const table = 'relief_payment_schedulers';
    const desc = await queryInterface.describeTable(table).catch(() => null);
    if (!desc) {
      return;
    }

    const add = async (column, def) => {
      const d = await queryInterface.describeTable(table).catch(() => null);
      if (d && !d[column]) {
        await queryInterface.addColumn(table, column, def);
      }
    };

    await add('totalExpectedRecords', { type: Sequelize.INTEGER, allowNull: true });
    await add('totalPushedToRemita', { type: Sequelize.INTEGER, allowNull: true, defaultValue: 0 });
    await add('totalAcceptedByRemita', { type: Sequelize.INTEGER, allowNull: true, defaultValue: 0 });
    await add('remitaFailureReason', { type: Sequelize.TEXT, allowNull: true });
    await add('systemFailureReason', { type: Sequelize.TEXT, allowNull: true });
  },

  async down(queryInterface) {
    const table = 'relief_payment_schedulers';
    const desc = await queryInterface.describeTable(table).catch(() => null);
    if (!desc) {
      return;
    }
    for (const col of [
      'systemFailureReason',
      'remitaFailureReason',
      'totalAcceptedByRemita',
      'totalPushedToRemita',
      'totalExpectedRecords',
    ]) {
      if (desc[col]) {
        await queryInterface.removeColumn(table, col);
      }
    }
  },
};
