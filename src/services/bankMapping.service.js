const httpStatus = require('http-status');
const { Bank } = require('../models/bank.model');
const remitaService = require('./remita.service');
const ApiError = require('../utils/ApiError');
const logger = require('../config/logger');
const { Op } = require('sequelize');
const { getRemitaCodeForBankName: getStaticRemitaCode } = require('../utils/remitaBankCodeResolver');

/** In-memory cache for Remita bank list */
let remitaBanksCache = null;
let remitaBanksCacheExpiry = 0;
const REMITA_BANKS_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

/**
 * Fetch Remita bank list and cache it
 * @returns {Promise<Array<{code: string, name: string}>>} Normalized bank list
 */
const getRemitaBanksCached = async () => {
  if (remitaBanksCache && Date.now() < remitaBanksCacheExpiry) {
    return remitaBanksCache;
  }
  try {
    const res = await remitaService.fetchBankList();
    const list = res?.data && Array.isArray(res.data) ? res.data : [];
    remitaBanksCache = list;
    remitaBanksCacheExpiry = Date.now() + REMITA_BANKS_CACHE_TTL_MS;
    logger.info(`Remita bank list cached: ${list.length} banks`);
    return remitaBanksCache;
  } catch (err) {
    logger.error('Failed to fetch Remita bank list:', err?.message);
    if (remitaBanksCache) return remitaBanksCache;
    throw err;
  }
};

/**
 * Fuzzy match bank name against a list of { code, name }
 * @param {string} bankName - Bank name to search
 * @param {Array<{code: string, name: string}>} banks - Bank list
 * @returns {{code: string, name: string}|null}
 */
const findBankInList = (bankName, banks) => {
  if (!bankName || !banks?.length) return null;
  const norm = normalizeBankName(bankName);
  for (const b of banks) {
    const bNorm = normalizeBankName(b.name);
    if (bNorm === norm) return b;
  }
  for (const b of banks) {
    const bNorm = normalizeBankName(b.name);
    if (bNorm.includes(norm) || norm.includes(bNorm)) return b;
  }
  for (const b of banks) {
    if (generateAliases(b.name).includes(norm)) return b;
  }
  return null;
};

/**
 * Normalize bank name for matching
 * Removes special characters, converts to lowercase, trims whitespace
 * @param {string} bankName - Bank name to normalize
 * @returns {string} Normalized bank name
 */
const normalizeBankName = (bankName) => {
  if (!bankName) return '';
  return bankName
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s]/g, '') // Remove special characters
    .replace(/\s+/g, '') // Remove all spaces
    .replace(/plc|limited|ltd|inc|incorporated/gi, ''); // Remove common suffixes
};

/**
 * Generate common aliases for a bank name
 * @param {string} bankName - Bank name
 * @returns {Array<string>} Array of possible aliases
 */
const generateAliases = (bankName) => {
  if (!bankName) return [];
  
  const normalized = normalizeBankName(bankName);
  const aliases = [normalized];
  
  // Common variations
  const variations = [
    bankName.toLowerCase().trim(),
    bankName.replace(/\s+/g, '').toLowerCase(),
    bankName.replace(/\s+/g, '-').toLowerCase(),
  ];
  
  variations.forEach(variation => {
    if (variation && !aliases.includes(variation)) {
      aliases.push(variation);
    }
  });
  
  return aliases;
};

/**
 * Sync banks from Remita API
 * Fetches bank list and updates local database
 * @returns {Promise<Object>} Sync result
 */
const syncBanksFromRemita = async () => {
  try {
    logger.info('Starting bank sync from Remita API...');
    remitaBanksCache = null;
    remitaBanksCacheExpiry = 0;

    // Fetch banks from Remita
    const remitaResponse = await remitaService.fetchBankList();
    
    if (!remitaResponse || !remitaResponse.data || !Array.isArray(remitaResponse.data)) {
      throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid response from Remita bank list API');
    }
    
    const remitaBanks = remitaResponse.data;
    logger.info(`Fetched ${remitaBanks.length} banks from Remita`);
    
    let created = 0;
    let updated = 0;
    let skipped = 0;
    
    // Process each bank (formatBankListResponse normalizes to code/name; fallback to bankCode/bankName)
    for (const remitaBank of remitaBanks) {
      const code = remitaBank.code ?? remitaBank.bankCode;
      const name = remitaBank.name ?? remitaBank.bankName;
      
      if (!code || !name) {
        logger.warn(`Skipping invalid bank entry: ${JSON.stringify(remitaBank)}`);
        skipped++;
        continue;
      }
      
      const normalizedName = normalizeBankName(name);
      const aliases = generateAliases(name);
      
      // Check if bank exists
      const existingBank = await Bank.findOne({ where: { code } });
      
      if (existingBank) {
        // Update existing bank
        await existingBank.update({
          name,
          normalizedName,
          aliases,
          isActive: true,
          lastSyncedAt: new Date(),
        });
        updated++;
      } else {
        // Create new bank
        await Bank.create({
          code,
          name,
          normalizedName,
          aliases,
          isActive: true,
          lastSyncedAt: new Date(),
        });
        created++;
      }
    }
    
    // Mark banks not in Remita response as inactive
    const remitaCodes = remitaBanks.map(b => b.code).filter(Boolean);
    const deactivated = await Bank.update(
      { isActive: false },
      {
        where: {
          code: { [Op.notIn]: remitaCodes },
          isActive: true,
        },
      }
    );
    
    logger.info(`Bank sync completed: ${created} created, ${updated} updated, ${skipped} skipped, ${deactivated[0]} deactivated`);
    
    return {
      success: true,
      created,
      updated,
      skipped,
      deactivated: deactivated[0],
      total: remitaBanks.length,
      syncedAt: new Date(),
    };
  } catch (error) {
    logger.error('Error syncing banks from Remita:', error);
    throw error;
  }
};

/**
 * Find bank by name using fuzzy matching
 * @param {string} bankName - Bank name to search for
 * @returns {Promise<Bank|null>} Matching bank or null
 */
const findBankByName = async (bankName) => {
  if (!bankName) return null;
  
  const normalizedSearch = normalizeBankName(bankName);
  
  // Strategy 1: Exact match on normalized name
  let bank = await Bank.findOne({
    where: {
      normalizedName: normalizedSearch,
      isActive: true,
    },
  });
  
  if (bank) {
    logger.info(`Found bank by exact normalized match: ${bankName} -> ${bank.code} (${bank.name})`);
    return bank;
  }
  
  // Strategy 2: Check aliases
  const allBanks = await Bank.findAll({
    where: { isActive: true },
  });
  
  for (const b of allBanks) {
    const bankAliases = b.aliases || [];
    if (bankAliases.includes(normalizedSearch)) {
      logger.info(`Found bank by alias match: ${bankName} -> ${b.code} (${b.name})`);
      return b;
    }
  }
  
  // Strategy 3: Partial match (contains)
  bank = await Bank.findOne({
    where: {
      normalizedName: { [Op.like]: `%${normalizedSearch}%` },
      isActive: true,
    },
  });
  
  if (bank) {
    logger.info(`Found bank by partial match: ${bankName} -> ${bank.code} (${bank.name})`);
    return bank;
  }
  
  // Strategy 4: Reverse partial match (search name contains bank name)
  for (const b of allBanks) {
    if (normalizedSearch.includes(b.normalizedName) || b.normalizedName.includes(normalizedSearch)) {
      logger.info(`Found bank by reverse partial match: ${bankName} -> ${b.code} (${b.name})`);
      return b;
    }
  }
  
  logger.warn(`No bank found for: ${bankName}`);
  return null;
};

/**
 * Get Remita bank code for a bank name
 * Tries Bank table first, then Remita API (cached) if not found
 * @param {string} bankName - Bank name
 * @returns {Promise<string|null>} Remita bank code or null
 */
const getRemitaBankCode = async (bankName) => {
  const staticCode = getStaticRemitaCode(bankName);
  if (staticCode) return staticCode;

  const bank = await findBankByName(bankName);
  if (bank) return bank.code;
  try {
    const remitaBanks = await getRemitaBanksCached();
    const match = findBankInList(bankName, remitaBanks);
    return match?.code || null;
  } catch (err) {
    return null;
  }
};

/**
 * Batch get Remita bank codes for multiple bank names
 * Uses Remita cache on demand when Bank table lacks a match
 * @param {Array<string>} bankNames - Array of bank names
 * @returns {Promise<Map<string, string>>} Map of bankName -> bankCode
 */
const batchGetRemitaBankCodes = async (bankNames) => {
  const codeMap = new Map();
  const uniqueNames = [...new Set(bankNames.filter(Boolean))];
  let remitaBanks = null;

  for (const bankName of uniqueNames) {
    const staticCode = getStaticRemitaCode(bankName);
    if (staticCode) {
      codeMap.set(bankName, staticCode);
      continue;
    }

    const bank = await findBankByName(bankName);
    if (bank) {
      codeMap.set(bankName, bank.code);
      continue;
    }
    try {
      remitaBanks = remitaBanks || (await getRemitaBanksCached());
      const match = findBankInList(bankName, remitaBanks);
      if (match) codeMap.set(bankName, match.code);
    } catch {
      // skip
    }
  }
  return codeMap;
};

/**
 * Get all active banks
 * @param {Object} options - Query options
 * @returns {Promise<Array<Bank>>} Array of banks
 */
const getAllBanks = async (options = {}) => {
  const { includeInactive = false } = options;
  
  const where = includeInactive ? {} : { isActive: true };
  
  return Bank.findAll({
    where,
    order: [['name', 'ASC']],
  });
};

/**
 * Get bank by code
 * @param {string} code - Bank code
 * @returns {Promise<Bank|null>} Bank or null
 */
const getBankByCode = async (code) => {
  return Bank.findOne({ where: { code, isActive: true } });
};

module.exports = {
  syncBanksFromRemita,
  findBankByName,
  getRemitaBankCode,
  batchGetRemitaBankCodes,
  getAllBanks,
  getBankByCode,
  normalizeBankName,
  generateAliases,
};

