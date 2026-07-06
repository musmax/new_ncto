const { REMITA_BANK_CODES } = require('../data/remitaBankCodes');

const normalizeBankName = (bankName) => {
  if (!bankName) return '';
  return String(bankName)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, '')
    .replace(/plc|limited|ltd|inc|incorporated|pcl/gi, '');
};

/** @type {Map<string, string>} normalized bank name → remitacode */
const exactLookup = new Map();

/** @type {{ norm: string, code: string }[]} */
const partialEntries = [];

for (const { bankname, remitacode } of REMITA_BANK_CODES) {
  const norm = normalizeBankName(bankname);
  if (!norm || !remitacode) continue;
  if (!exactLookup.has(norm)) {
    exactLookup.set(norm, String(remitacode));
    partialEntries.push({ norm, code: String(remitacode) });
  }
}

/**
 * Resolve Remita bank code from static list when bankName matches.
 * @param {string|null|undefined} bankName
 * @returns {string|null}
 */
const getRemitaCodeForBankName = (bankName) => {
  if (!bankName) return null;
  const norm = normalizeBankName(bankName);
  if (!norm) return null;

  if (exactLookup.has(norm)) return exactLookup.get(norm);

  for (const { norm: bNorm, code } of partialEntries) {
    if (bNorm.includes(norm) || norm.includes(bNorm)) return code;
  }

  return null;
};

/**
 * @param {string[]} bankNames
 * @returns {Map<string, string>} bankName → remitacode (only matched names)
 */
const batchGetRemitaCodesForBankNames = (bankNames) => {
  const map = new Map();
  const unique = [...new Set((bankNames || []).filter(Boolean))];
  for (const name of unique) {
    const code = getRemitaCodeForBankName(name);
    if (code) map.set(name, code);
  }
  return map;
};

module.exports = {
  getRemitaCodeForBankName,
  batchGetRemitaCodesForBankNames,
  normalizeBankName,
};
