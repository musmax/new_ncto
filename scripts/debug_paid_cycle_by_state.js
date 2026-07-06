const path = require('path');

process.env.NODE_ENV = 'development';
process.env.DB_NAME = 'ncto';

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { sequelize } = require('../src/config/database');
const { association } = require('../src/models');

async function main() {
  const reliefIdArg = process.argv.find((a) => /^--reliefId=/.test(a));
  const reliefId = reliefIdArg ? Number(String(reliefIdArg).split('=')[1]) : 37;
  const stateArg = process.argv.find((a) => /^--state=/.test(a));
  const state = stateArg ? String(stateArg).split('=')[1] : 'Abia';
  const dueArg = process.argv.find((a) => /^--due=/.test(a));
  const due = dueArg ? String(dueArg).split('=')[1] : 'true';

  if (!Number.isFinite(reliefId) || reliefId <= 0) {
    console.error('Invalid --reliefId');
    process.exit(1);
  }

  association();
  await sequelize.authenticate();

  const dueBool = due === 'true' ? 1 : due === 'false' ? 0 : null;

  const whereDue = dueBool === null ? '' : 'AND rb.isDueForPayment = :dueBool';

  const [rows] = await sequelize.query(
    `
    SELECT
      rib.paidCycle AS paidCycle,
      COUNT(*) AS cnt
    FROM real_intervention_beneficiaries rib
    JOIN real_beneficiaries rb
      ON rb.id = rib.realBeneficiaryId
    WHERE rib.reliefId = :reliefId
      AND rb.stateOfResidence LIKE :stateLike
      ${whereDue}
      AND rib.deletedAt IS NULL
    GROUP BY rib.paidCycle
    ORDER BY rib.paidCycle IS NULL DESC, rib.paidCycle ASC
    `,
    {
      replacements: {
        reliefId,
        stateLike: `%${state}%`,
        dueBool,
      },
    }
  );

  const [total] = await sequelize.query(
    `
    SELECT COUNT(*) AS cnt
    FROM real_intervention_beneficiaries rib
    JOIN real_beneficiaries rb
      ON rb.id = rib.realBeneficiaryId
    WHERE rib.reliefId = :reliefId
      AND rb.stateOfResidence LIKE :stateLike
      ${whereDue}
      AND rib.deletedAt IS NULL
    `,
    {
      replacements: {
        reliefId,
        stateLike: `%${state}%`,
        dueBool,
      },
    }
  );

  console.log(`reliefId=${reliefId} state=${state} isDueForPayment=${due}`);
  console.log('paidCycle distribution (not deleted):', rows);
  console.log(`total rows (not deleted): ${Number(total?.[0]?.cnt ?? 0)}`);

  await sequelize.close();
}

main().catch((err) => {
  console.error('FATAL:', err);
  process.exit(1);
});

