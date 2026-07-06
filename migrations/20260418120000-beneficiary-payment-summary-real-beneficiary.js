'use strict';

/**
 * Allow payment summaries for RealBeneficiary rows (upload + payments on real_* tables).
 * Legacy rows keep beneficiaryId set; real rows use realBeneficiaryId with beneficiaryId null.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const table = 'beneficiary_payment_summaries';
    const desc = await queryInterface.describeTable(table).catch(() => null);
    if (!desc) {
      return;
    }

    await queryInterface.removeIndex(table, 'unique_beneficiary_relief_summary').catch(() => {});

    if (desc.beneficiaryId && desc.beneficiaryId.allowNull === false) {
      await queryInterface.changeColumn(table, 'beneficiaryId', {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'beneficiaries', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      });
    }

    if (!desc.realBeneficiaryId) {
      await queryInterface.addColumn(table, 'realBeneficiaryId', {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'real_beneficiaries', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      });
    }

    await queryInterface
      .addIndex(table, ['reliefId', 'realBeneficiaryId'], {
        unique: true,
        name: 'uniq_bps_relief_real_beneficiary',
      })
      .catch((e) => {
        if (!String(e.message).includes('Duplicate') && !String(e.message).includes('already exists')) throw e;
      });

    await queryInterface
      .addIndex(table, ['reliefId', 'beneficiaryId'], {
        unique: true,
        name: 'uniq_bps_relief_legacy_beneficiary',
      })
      .catch((e) => {
        if (!String(e.message).includes('Duplicate') && !String(e.message).includes('already exists')) throw e;
      });
  },

  async down(queryInterface, Sequelize) {
    const table = 'beneficiary_payment_summaries';
    await queryInterface.removeIndex(table, 'uniq_bps_relief_real_beneficiary').catch(() => {});
    await queryInterface.removeIndex(table, 'uniq_bps_relief_legacy_beneficiary').catch(() => {});

    const desc = await queryInterface.describeTable(table).catch(() => null);
    if (desc?.realBeneficiaryId) {
      await queryInterface.removeColumn(table, 'realBeneficiaryId');
    }

    await queryInterface.changeColumn(table, 'beneficiaryId', {
      type: Sequelize.INTEGER,
      allowNull: false,
      references: { model: 'beneficiaries', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    });

    await queryInterface.addConstraint(table, {
      fields: ['beneficiaryId', 'reliefId'],
      type: 'unique',
      name: 'unique_beneficiary_relief_summary',
    }).catch(() => {});
  },
};
