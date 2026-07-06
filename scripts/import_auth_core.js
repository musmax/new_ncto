/**
 * Import seed .sql dump (from export_auth_core.js).
 *
 * Usage:
 *   node scripts/import_auth_core.js exports/auth_core_seed.sql --set=auth
 *   node scripts/import_auth_core.js exports/reference_core_seed.sql --set=reference
 *
 * Re-importing --set=reference only truncates/reloads lookup tables — users stay intact.
 */

const path = require('path');
const fs = require('fs');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { sequelize } = require('../src/config/database');
const {
  resolveTableSet,
  buildInsertSql,
  splitSqlStatements,
} = require('./lib/auth_core_tables');

function parseArg(prefix, fallback) {
  const hit = process.argv.find((a) => a.startsWith(`${prefix}=`));
  return hit ? String(hit).split('=').slice(1).join('=').trim() : fallback;
}

async function importFromSql(filePath) {
  const sqlText = fs.readFileSync(filePath, 'utf8');
  const statements = splitSqlStatements(sqlText);

  console.log(`[import-seed] executing ${statements.length.toLocaleString()} SQL statements...`);

  let done = 0;
  for (const stmt of statements) {
    await sequelize.query(stmt);
    done += 1;
    if (done % 25 === 0) {
      console.log(`[import-seed] ... ${done}/${statements.length}`);
    }
  }
}

async function importFromJson(filePath, setName) {
  const { tables: tableOrder } = resolveTableSet(setName);
  const payload = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  const data = payload.tables || payload;

  await sequelize.query('SET FOREIGN_KEY_CHECKS = 0');

  for (const table of tableOrder) {
    const rows = data[table];
    if (!rows || !rows.length) continue;

    await sequelize.query(`TRUNCATE TABLE \`${table}\``);

    for (const stmt of buildInsertSql(table, rows)) {
      await sequelize.query(stmt.replace(/;\s*$/, ''));
    }

    if (rows[0].id != null) {
      const maxId = rows.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0);
      if (maxId > 0) {
        await sequelize.query(`ALTER TABLE \`${table}\` AUTO_INCREMENT = ${maxId + 1}`);
      }
    }

    console.log(`[import-seed] ${table}: ${rows.length.toLocaleString()} rows`);
  }

  await sequelize.query('SET FOREIGN_KEY_CHECKS = 1');
}

async function main() {
  const fileArg = process.argv.find((a) => /\.(sql|json)$/i.test(a));
  const filePath = fileArg ? path.resolve(process.cwd(), fileArg) : null;
  const setName = parseArg('--set', 'auth');

  if (!filePath || !fs.existsSync(filePath)) {
    console.error('Usage: node scripts/import_auth_core.js exports/<file>.sql --set=auth|reference|all');
    process.exit(1);
  }

  sequelize.options.logging = false;
  await sequelize.authenticate();

  console.log(`[import-seed] target DB: ${sequelize.getDatabaseName()}`);
  console.log(`[import-seed] file: ${filePath}`);
  console.log(`[import-seed] set: ${setName}`);

  if (setName === 'reference') {
    console.log('[import-seed] reference import — users / roles / orgs are NOT in this dump and will not be changed.');
  } else if (setName === 'auth') {
    console.log('[import-seed] auth import — will replace users, orgs, roles, permissions in this file.');
  }

  if (filePath.toLowerCase().endsWith('.sql')) {
    await importFromSql(filePath);
  } else {
    await importFromJson(filePath, setName);
  }

  console.log('\n[import-seed] DONE.');
  await sequelize.close();
}

main().catch((err) => {
  console.error('FATAL:', err.message || err);
  process.exit(1);
});
