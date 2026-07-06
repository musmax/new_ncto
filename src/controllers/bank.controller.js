const httpStatus = require('http-status');
const catchAsync = require('../utils/catchAsync');
const { bankMappingService, remitaService } = require('../services');
const pick = require('../utils/pick');

/**
 * Get all banks from local database
 * @route GET /v1/banks
 */
const getAllBanks = catchAsync(async (req, res) => {
  const { includeInactive } = req.query;
  const options = {
    includeInactive: includeInactive === 'true',
  };
  
  const banks = await bankMappingService.getAllBanks(options);
  
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Banks fetched successfully',
    data: banks,
    count: banks.length,
  });
});

/**
 * Get bank by code
 * @route GET /v1/banks/:code
 */
const getBankByCode = catchAsync(async (req, res) => {
  const { code } = req.params;
  const bank = await bankMappingService.getBankByCode(code);
  
  if (!bank) {
    return res.status(httpStatus.NOT_FOUND).send({
      success: false,
      message: 'Bank not found',
    });
  }
  
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Bank fetched successfully',
    data: bank,
  });
});

/**
 * Sync banks from Remita API
 * Fetches banks from Remita and updates local database
 * @route POST /v1/banks/sync
 */
const syncBanksFromRemita = catchAsync(async (req, res) => {
  const result = await bankMappingService.syncBanksFromRemita();
  
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Banks synced successfully from Remita',
    data: result,
  });
});

/**
 * Get banks directly from Remita API (without saving to database)
 * Useful for testing or viewing raw Remita response
 * @route GET /v1/banks/remita
 */
const getBanksFromRemita = catchAsync(async (req, res) => {
  const remitaResponse = await remitaService.fetchBankList();
  
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Banks fetched successfully from Remita',
    data: remitaResponse.data || remitaResponse,
    rawResponse: remitaResponse,
  });
});

/**
 * Debug endpoint to check Remita configuration (without exposing sensitive data)
 * @route GET /v1/banks/config-check
 */
const checkRemitaConfig = catchAsync(async (req, res) => {
  const { remita } = require('../config/config');
  
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Remita configuration check',
    config: {
      baseUrl: remita.baseUrl,
      hasUsername: !!remita.username,
      hasPassword: !!remita.password,
      hasMerchantId: !!remita.merchantId,
      hasApiKey: !!remita.apiKey,
      hasApiToken: !!remita.apiToken,
      hasSecretKey: !!remita.secretKey,
      hasServiceTypeId: !!remita.serviceTypeId,
    },
    endpoints: {
      bankList: `${remita.baseUrl}/services/connect-gateway/api/v1/interbank/transaction/bank/list`,
      alternative1: `${remita.baseUrl}/api/v1/interbank/transaction/bank/list`,
      alternative2: `https://api.remita.net/services/connect-gateway/api/v1/interbank/transaction/bank/list`,
    },
  });
});

/**
 * Find bank by name (fuzzy matching)
 * @route GET /v1/banks/search?name=GTBank
 */
const searchBankByName = catchAsync(async (req, res) => {
  const { name } = req.query;
  
  if (!name) {
    return res.status(httpStatus.BAD_REQUEST).send({
      success: false,
      message: 'Bank name is required',
    });
  }
  
  const bank = await bankMappingService.findBankByName(name);
  
  if (!bank) {
    return res.status(httpStatus.NOT_FOUND).send({
      success: false,
      message: `No bank found matching: ${name}`,
    });
  }
  
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Bank found successfully',
    data: bank,
  });
});

module.exports = {
  getAllBanks,
  getBankByCode,
  syncBanksFromRemita,
  getBanksFromRemita,
  searchBankByName,
  checkRemitaConfig,
};

