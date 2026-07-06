const path = require('path');

process.env.NODE_ENV = 'development';
process.env.DB_NAME = 'ncto';

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { sequelize } = require('../src/config/database');
const { association } = require('../src/models');

async function main() {
  const reliefIdArg = process.argv.find((a) => /^--reliefId=/.test(a));
  const reliefId = reliefIdArg ? Number(String(reliefIdArg).split('=')[1]) : 37;
  if (!Number.isFinite(reliefId) || reliefId <= 0) {
    console.error('Invalid --reliefId');
    process.exit(1);
  }

  association();
  await sequelize.authenticate();

  const [rows] = await sequelize.query(
    `
    SELECT
      paidCycle,
      COUNT(*) AS cnt
    FROM real_intervention_beneficiaries
    WHERE reliefId = :reliefId
    GROUP BY paidCycle
    ORDER BY paidCycle IS NULL DESC, paidCycle ASC
    `,
    { replacements: { reliefId } }
  );

  const [rows0orNull] = await sequelize.query(
    `
    SELECT COUNT(*) AS cnt
    FROM real_intervention_beneficiaries
    WHERE reliefId = :reliefId
      AND (paidCycle = 0 OR paidCycle IS NULL)
    `,
    { replacements: { reliefId } }
  );

  let rowsNotDeleted = null;
  let total0orNullNotDeleted = null;
  try {
    const [rowsNd] = await sequelize.query(
      `
      SELECT
        paidCycle,
        COUNT(*) AS cnt
      FROM real_intervention_beneficiaries
      WHERE reliefId = :reliefId
        AND deletedAt IS NULL
      GROUP BY paidCycle
      ORDER BY paidCycle IS NULL DESC, paidCycle ASC
      `,
      { replacements: { reliefId } }
    );
    rowsNotDeleted = rowsNd;

    const [rows0Nd] = await sequelize.query(
      `
      SELECT COUNT(*) AS cnt
      FROM real_intervention_beneficiaries
      WHERE reliefId = :reliefId
        AND deletedAt IS NULL
        AND (paidCycle = 0 OR paidCycle IS NULL)
      `,
      { replacements: { reliefId } }
    );
    total0orNullNotDeleted = Number(rows0Nd?.[0]?.cnt ?? 0);
  } catch (e) {
    // table might not be paranoid; ignore
  }

  const total0orNull = Number(rows0orNull?.[0]?.cnt ?? 0);
  console.log(`reliefId=${reliefId}`);
  console.log('paidCycle distribution:', rows);
  console.log(`count(paidCycle=0 or NULL): ${total0orNull}`);
  if (rowsNotDeleted) {
    console.log('paidCycle distribution (deletedAt IS NULL):', rowsNotDeleted);
    console.log(`count(paidCycle=0 or NULL) (deletedAt IS NULL): ${total0orNullNotDeleted}`);
  }

  await sequelize.close();
}

main().catch((err) => {
  console.error('FATAL:', err);
  process.exit(1);
});

