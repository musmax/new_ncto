/** Auth / RBAC (import first on a fresh dev DB). */
const AUTH_TABLES_IN_ORDER = [
  'permissions',
  'organisations',
  'roles',
  'users',
  'role_permission',
  'user_role',
  'organisation_users',
];

/**
 * Lookup & config (import after auth — safe to re-import without touching users).
 * `countries` included because `states.countryId` usually references it.
 */
const REFERENCE_TABLES_IN_ORDER = [
  'countries',
  'regions',
  'states',
  'cities',
  'currencies',
  'modules',
  'public_constants',
  'departments',
  'relief_roles',
  'relief_role_permissions',
];

const TABLE_SETS = {
  auth: AUTH_TABLES_IN_ORDER,
  reference: REFERENCE_TABLES_IN_ORDER,
  all: [...AUTH_TABLES_IN_ORDER, ...REFERENCE_TABLES_IN_ORDER],
};

function resolveTableSet(name) {
  const key = String(name || 'auth').toLowerCase();
  if (!TABLE_SETS[key]) {
    throw new Error(`Unknown --set=${name}. Use auth | reference | all`);
  }
  return { key, tables: TABLE_SETS[key] };
}

function sqlValue(v) {
  if (v === null || v === undefined) return 'NULL';
  if (Buffer.isBuffer(v)) return `X'${v.toString('hex')}'`;
  if (v instanceof Date) {
    return `'${v.toISOString().slice(0, 19).replace('T', ' ')}'`;
  }
  if (typeof v === 'boolean') return v ? '1' : '0';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'NULL';
  if (typeof v === 'object') {
    return `'${JSON.stringify(v).replace(/\\/g, '\\\\').replace(/'/g, "''")}'`;
  }
  return `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "''")}'`;
}

function buildInsertSql(table, rows, chunkSize = 50) {
  if (!rows.length) return [];

  const columns = Object.keys(rows[0]);
  const colList = columns.map((c) => `\`${c}\``).join(', ');
  const statements = [];

  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const valueSets = chunk
      .map((row) => `(${columns.map((c) => sqlValue(row[c])).join(', ')})`)
      .join(',\n');
    statements.push(`INSERT INTO \`${table}\` (${colList}) VALUES\n${valueSets};`);
  }

  return statements;
}

function splitSqlStatements(sqlText) {
  const lines = sqlText.split(/\r?\n/);
  const statements = [];
  let buf = '';

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('--')) continue;

    buf += `${line}\n`;
    if (trimmed.endsWith(';')) {
      const stmt = buf.trim();
      if (stmt) statements.push(stmt.replace(/;\s*$/, ''));
      buf = '';
    }
  }

  if (buf.trim()) statements.push(buf.trim());
  return statements;
}

module.exports = {
  AUTH_TABLES_IN_ORDER,
  REFERENCE_TABLES_IN_ORDER,
  TABLE_SETS,
  resolveTableSet,
  sqlValue,
  buildInsertSql,
  splitSqlStatements,
};
