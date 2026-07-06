/**
 * Export seed data as .sql dump (no mysqldump).
 *
 * Sets:
 *   auth      — permissions, organisations, roles, users, links (default)
 *   reference — countries, regions, states, cities, currencies, modules,
 *               public_constants, departments, relief_roles, relief_role_permissions
 *   all       — auth + reference in one file
 *
 * Usage:
 *   node scripts/export_auth_core.js --set=auth
 *   node scripts/export_auth_core.js --set=reference
 *   node scripts/export_auth_core.js --set=all --out=exports/full_seed.sql
 */

const path = require('path');
const fs = require('fs');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { sequelize } = require('../src/config/database');
const { resolveTableSet, buildInsertSql } = require('./lib/auth_core_tables');

function parseArg(prefix, fallback) {
  const hit = process.argv.find((a) => a.startsWith(`${prefix}=`));
  return hit ? String(hit).split('=').slice(1).join('=').trim() : fallback;
}

const DEFAULT_OUT = {
  auth: 'exports/auth_core_seed.sql',
  reference: 'exports/reference_core_seed.sql',
  all: 'exports/full_core_seed.sql',
};

async function tableExists(name) {
  const [rows] = await sequelize.query(
    `
    SELECT 1 AS ok
    FROM information_schema.tables
    WHERE table_schema = DATABASE()
      AND table_name = :name
    LIMIT 1
    `,
    { replacements: { name } }
  );
  return rows && rows.length > 0;
}

async function exportTable(name) {
  const [rows] = await sequelize.query(`SELECT * FROM \`${name}\``);
  return rows || [];
}

async function main() {
  const { key: setName, tables } = resolveTableSet(parseArg('--set', 'auth'));
  const outPath = path.resolve(parseArg('--out', path.join(process.cwd(), DEFAULT_OUT[setName])));

  sequelize.options.logging = false;
  await sequelize.authenticate();

  const dbName = sequelize.getDatabaseName();
  const lines = [
    `-- NCTO seed dump — set: ${setName}`,
    `-- Database: ${dbName}`,
    `-- Exported: ${new Date().toISOString()}`,
    `-- Import: node scripts/import_auth_core.js ${path.basename(outPath)} --set=${setName}`,
    '',
    'SET NAMES utf8mb4;',
    'SET FOREIGN_KEY_CHECKS = 0;',
    '',
  ];

  if (setName === 'reference') {
    lines.push(
      '-- NOTE: Import auth (users/orgs) first. Re-importing this file does NOT touch users.',
      ''
    );
  }

  for (const table of tables) {
    const exists = await tableExists(table);
    if (!exists) {
      console.warn(`[export-seed] skip missing table: ${table}`);
      continue;
    }

    const rows = await exportTable(table);
    console.log(`[export-seed] ${table}: ${rows.length.toLocaleString()} rows`);

    lines.push(`-- ----------------------------`);
    lines.push(`-- Table: ${table} (${rows.length} rows)`);
    lines.push(`-- ----------------------------`);
    lines.push(`TRUNCATE TABLE \`${table}\`;`);
    lines.push('');

    if (rows.length) {
      lines.push(...buildInsertSql(table, rows));
      lines.push('');

      if (rows[0].id != null) {
        const maxId = rows.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0);
        if (maxId > 0) {
          lines.push(`ALTER TABLE \`${table}\` AUTO_INCREMENT = ${maxId + 1};`);
          lines.push('');
        }
      }
    }
  }

  lines.push('SET FOREIGN_KEY_CHECKS = 1;');
  lines.push('');

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${lines.join('\n')}`, 'utf8');

  console.log(`\n[export-seed] wrote ${outPath}`);
  if (setName === 'reference') {
    console.log('[export-seed] Safe to re-import on new server without affecting users:');
    console.log(`  node scripts/import_auth_core.js ${path.relative(process.cwd(), outPath)} --set=reference`);
  }

  await sequelize.close();
}

main().catch((err) => {
  console.error('FATAL:', err.message || err);
  process.exit(1);
});
