const httpStatus = require('http-status');
const axios = require('axios');
const crypto = require('crypto');
const ApiError = require('../utils/ApiError');
const { remita } = require('../config/config');
const logger = require('../config/logger');

/**
 * Generate Remita HMAC SHA512 signature
 * @param {string} requestData - The request data to sign
 * @returns {string} - The generated signature
 */
const generateRemitaSignature = (requestData) => {
  const secretKey = remita.apiToken || remita.secretKey;
  if (!secretKey) {
    throw new ApiError(httpStatus.INTERNAL_SERVER_ERROR, 'Remita API token or secret key not configured');
  }
  
  const hash = crypto.createHmac('sha512', secretKey).update(requestData).digest('hex');
  return hash;
};

/**
 * Get Remita API headers for RITS v2 (Bulk Payment API)
 * @param {object} requestData - The request payload
 * @returns {object} - Headers object for Remita API
 */
const getRemitaHeaders = (requestData) => {
  const requestString = JSON.stringify(requestData);
  const secretKey = remita.apiToken || remita.secretKey;
  
  if (!secretKey) {
    throw new ApiError(httpStatus.INTERNAL_SERVER_ERROR, 'Remita API token or secret key not configured');
  }
  
  const signature = generateRemitaSignature(requestString);
  
  return {
    'Content-Type': 'application/json',
    'Authorization': `remitaConsumerKey=${remita.apiKey},remitaConsumerSecret=${secretKey}`,
    'X-API-Key': remita.apiKey,
    'X-Signature': signature,
  };
};

/**
 * Get Remita API headers for RITS v3 (Connect Gateway API)
 * Uses Basic Auth with username/password
 * @returns {object} - Headers object for Remita API
 */
/** Cached Bearer token for non-financial integration API */
let cachedBearerToken = null;
let cachedBearerTokenExpiry = 0; 
const TOKEN_CACHE_BUFFER_MS = 60 * 1000; // refresh 1 min before expiry

/** Cached org tokens: Map<orgId, { token, expiresAt }> */
const orgTokenCache = new Map(); 
const DEMO_REMITA_USERNAME = 'C9MEL4NMZM7CNM5M';
const DEMO_REMITA_PASSWORD = 'N7VSULFSJW25CEMQ740DNM8236JDIA3N';

// Hardcoded demo URLs - fallback when .env fails or returns 404
const DEMO_REDGATE_TOKEN_URL = 'https://demo.remita.net/remita/exapp/api/v1/redgate/auth/realms/remita/protocol/openid-connect/token';
const DEMO_UAA_TOKEN_URL = 'https://demo.remita.net/remita/exapp/api/v1/send/api/uaasvc/uaa/token';
const DEMO_REMITA_BASE_URL = 'https://api-demo.systemspecsng.com';

/**
 * Get Bearer token for organisation - uses org Remita credentials or demo fallback
 * POST .../uaasvc/uaa/token with { username, password }
 * @param {Object} organisation - Organisation with remita_username, remita_password
 * @returns {Promise<string>} Bearer token
 */
const getRemitaBearerTokenForOrganisation = async (organisation) => {
  const orgId = organisation?.id;
  const username = organisation?.remita_username || organisation?.remitaUsername;
  const password = organisation?.remita_password || organisation?.remitaPassword;

  const useOrgCreds = username && password;
  const finalUsername = useOrgCreds ? username : DEMO_REMITA_USERNAME;
  const finalPassword = useOrgCreds ? password : DEMO_REMITA_PASSWORD;

  const cacheKey = useOrgCreds ? `org-${orgId}` : 'demo';
  const cached = orgTokenCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt - TOKEN_CACHE_BUFFER_MS) {
    return cached.token; 
  }

  // UAA endpoint is different from redgate - always use demo UAA URL (REMITA_TOKEN_URL is for redgate)
  const tokenUrl = remita.demoUaaTokenUrl;

  try {
    const { data } = await axios({
      method: 'post',
      url: tokenUrl,
      headers: { 'Content-Type': 'application/json' },
      data: { username: finalUsername, password: finalPassword },
      timeout: 15000,
    });

    if (data?.status !== '00' && data?.status !== 0) {
      throw new ApiError(httpStatus.UNAUTHORIZED, data?.message || 'Failed to obtain Remita token');
    }

    const dataArr = Array.isArray(data?.data) ? data.data : data?.data ? [data.data] : [];
    const accessToken = dataArr[0]?.accessToken;
    const expiresIn = dataArr[0]?.expiresIn ?? 3600;

    if (!accessToken) {
      throw new ApiError(httpStatus.INTERNAL_SERVER_ERROR, data?.message || 'No access token in Remita response');
    }

    const token = String(accessToken).trim();
    orgTokenCache.set(cacheKey, { token, expiresAt: Date.now() + expiresIn * 1000 });
    return token;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('Remita getRemitaBearerTokenForOrganisation error:', error?.response?.data || error.message);
    if (error.response?.status === 401) {
      throw new ApiError(httpStatus.UNAUTHORIZED, 'Invalid Remita credentials for organisation. Check remita_username and remita_password.');
    }
    throw new ApiError(
      httpStatus.INTERNAL_SERVER_ERROR,
      error.response?.data?.message || error.message || 'Failed to obtain Remita Bearer token for organisation'
    );
  }
};

/**
 * Get Bearer token for non-financial integration API (status, details, bulk initiate)
 * Uses REMITA_BEARER_TOKEN if set, else fetches via username/password
 * @returns {Promise<string>} Bearer token
 */
// Add this ABOVE the getRemitaBearerToken function in your remita.service.js

/**
 * Get Bearer token for non-financial integration API (status, details, bulk initiate)
 * Uses REMITA_BEARER_TOKEN if set, else fetches via username/password
 * @returns {Promise<string>} Bearer token
 */
const getRemitaBearerToken = async () => {
  try {
    // 2. Check cache
    if (cachedBearerToken && Date.now() < cachedBearerTokenExpiry - TOKEN_CACHE_BUFFER_MS) {
      logger.info('✅ Using cached Bearer token (valid for ' + Math.floor((cachedBearerTokenExpiry - Date.now()) / 1000) + 's)');
      console.log('[Remita auth] using cached bearer token', {
        ttlSec: Math.floor((cachedBearerTokenExpiry - Date.now()) / 1000),
        tokenChars: String(cachedBearerToken).length,
      });
      return cachedBearerToken;
    }

    // 3. Validate credentials exist
    const username = remita.username;
    const password = remita.password;

    console.log('[Remita auth] fetching new bearer token from UAA', {
      tokenUrl: remita.remitaTokenUrl || '(unset)',
      hasUsername: Boolean(username),
      hasPassword: Boolean(password),
    });
    if (!username || !password) {
      const error = new ApiError(
        httpStatus.INTERNAL_SERVER_ERROR,
        'Remita credentials not configured. Set REMITA_USERNAME and REMITA_PASSWORD in .env'
      );
      logger.error('❌ Missing Remita credentials:', {
        hasUsername: !!remita.username,
        hasPassword: !!remita.password,
        hasDemo: !!DEMO_REMITA_USERNAME
      });
      throw error;
    }

    // 4. Fetch new token from UAA endpoint
    logger.info('🔄 Fetching new Bearer token from Remita UAA...');
    logger.info('   Username:', username);
    logger.info('   Endpoint:', DEMO_UAA_TOKEN_URL);

    const response = await axios({
      method: 'post',
      url: remita.remitaTokenUrl,
      headers: { 
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      data: { 
        username, 
        password 
      },
      timeout: 20000, // Increased timeout for production
      validateStatus: () => true, // Don't throw on non-2xx status
    });

    // 5. Log response for debugging
    logger.info('📨 Remita token API response:', {
      status: response.status,
      statusText: response.statusText,
      dataStatus: response.data?.status,
      hasData: !!response.data?.data,
      dataType: Array.isArray(response.data?.data) ? 'array' : typeof response.data?.data,
      fullResponse: JSON.stringify(response.data)
    });

    // 6. Check HTTP status
    if (response.status !== 200 && response.status !== 201) {
      const errorMsg = response.data?.message || 
                      response.data?.error || 
                      response.data?.responseMsg ||
                      `HTTP ${response.status}: ${response.statusText}`;
      logger.error('❌ Remita token API HTTP error:', {
        status: response.status,
        message: errorMsg,
        data: response.data
      });
      throw new ApiError(
        response.status === 401 ? httpStatus.UNAUTHORIZED : httpStatus.BAD_REQUEST,
        errorMsg
      );
    }

    const data = response.data;

    // 7. Check Remita API status code
    if (data?.status !== '00' && data?.status !== 0 && data?.status !== '0') {
      const errorMsg = data?.message || data?.responseMsg || data?.error || 
                      `Remita API returned status: ${data?.status}`;
      logger.error('❌ Remita token request failed:', {
        remitaStatus: data?.status,
        message: errorMsg,
        fullResponse: data
      });
      throw new ApiError(httpStatus.UNAUTHORIZED, errorMsg);
    }

    // 8. Extract access token from response
    const dataArr = Array.isArray(data?.data) ? data.data : (data?.data ? [data.data] : []);
    
    if (dataArr.length === 0) {
      logger.error('❌ Empty data array in Remita response:', data);
      throw new ApiError(
        httpStatus.INTERNAL_SERVER_ERROR,
        'No data in Remita token response. Check API credentials and endpoint.'
      );
    }

    const accessToken = dataArr[0]?.accessToken;
    const expiresIn = dataArr[0]?.expiresIn ?? 3600;

    if (!accessToken) {
      logger.error('❌ No accessToken in Remita response:', {
        data: dataArr[0],
        fullResponse: data
      });
      throw new ApiError(
        httpStatus.INTERNAL_SERVER_ERROR,
        'No access token in Remita response. Response structure may have changed.'
      );
    }

    // 9. Cache the token
    cachedBearerToken = String(accessToken).trim();
    cachedBearerTokenExpiry = Date.now() + expiresIn * 1000;

    const expiryDate = new Date(cachedBearerTokenExpiry);
    logger.info('✅ Bearer token obtained successfully', {
      expiresIn: `${expiresIn}s`,
      expiresAt: expiryDate.toISOString(),
      expiresAtLocal: expiryDate.toLocaleString('en-NG', { timeZone: 'Africa/Lagos' })
    });
    console.log('[Remita auth] fresh bearer token obtained', {
      expiresInSec: expiresIn,
      tokenChars: cachedBearerToken.length,
    });

    return cachedBearerToken;

  } catch (error) {
    // If it's already an ApiError with a message, just throw it
    if (error instanceof ApiError && error.message) {
      throw error;
    }

    // Build detailed error info
    const errorDetails = {
      type: error.constructor?.name || 'Error',
      message: error.message || 'Unknown error during token fetch',
      code: error.code,
      httpStatus: error.response?.status,
      httpStatusText: error.response?.statusText,
      responseData: error.response?.data,
      requestUrl: error.config?.url,
      requestMethod: error.config?.method,
      hasResponse: !!error.response,
      hasRequest: !!error.request,
    };

    logger.error('❌ Remita getRemitaBearerToken error:', JSON.stringify(errorDetails, null, 2));

    // Handle network/connection errors
    if (error.code === 'ECONNREFUSED') {
      throw new ApiError(
        httpStatus.SERVICE_UNAVAILABLE,
        'Cannot connect to Remita API - connection refused. Check network/firewall.'
      );
    }

    if (error.code === 'ETIMEDOUT' || error.code === 'ESOCKETTIMEDOUT') {
      throw new ApiError(
        httpStatus.SERVICE_UNAVAILABLE,
        'Remita API connection timeout. Server may be slow or unreachable.'
      );
    }

    if (error.code === 'ENOTFOUND') {
      throw new ApiError(
        httpStatus.SERVICE_UNAVAILABLE,
        'Cannot resolve Remita API hostname. Check DNS/network configuration.'
      );
    }

    // Handle HTTP response errors
    if (error.response) {
      const status = error.response.status;
      const responseData = error.response.data;

      if (status === 401 || status === 403) {
        throw new ApiError(
          httpStatus.UNAUTHORIZED,
          'Invalid Remita credentials. Verify REMITA_USERNAME and REMITA_PASSWORD in .env'
        );
      }

      if (status === 404) {
        throw new ApiError(
          httpStatus.NOT_FOUND,
          'Remita token endpoint not found. API URL may have changed.'
        );
      }

      const errorMessage = 
        responseData?.message ||
        responseData?.error ||
        responseData?.error_description ||
        responseData?.responseMsg ||
        `Remita API error (HTTP ${status})`;

      throw new ApiError(status || httpStatus.BAD_REQUEST, errorMessage);
    }

    // Fallback error with maximum detail
    const fallbackMessage = 
      error.message ||
      error.toString() ||
      'Failed to obtain Remita Bearer token - unknown error';

    throw new ApiError(httpStatus.INTERNAL_SERVER_ERROR, fallbackMessage);
  }
}; 

const getRemitaV3Headers = () => {
  if (!remita.username || !remita.password) {
    // Fallback to v2 if v3 credentials not available
    if (remita.apiKey && remita.secretKey) {
      logger.info('Using RITS v2 credentials (apiKey/secretKey) as fallback');
      return {
        'Content-Type': 'application/json',
        'Authorization': `remitaConsumerKey=${remita.apiKey},remitaConsumerSecret=${remita.secretKey}`,
      };
    }
    logger.error('Remita credentials check:', {
      hasUsername: !!remita.username,
      hasPassword: !!remita.password,
      hasApiKey: !!remita.apiKey,
      hasSecretKey: !!remita.secretKey,
    });
    throw new ApiError(httpStatus.INTERNAL_SERVER_ERROR, 'Remita v3 credentials (username/password) not configured. Please check your .env file.');
  }
  
  // Basic Auth: base64 encode username:password
  const credentials = Buffer.from(`${remita.username}:${remita.password}`).toString('base64');
  
  logger.info('Using RITS v3 credentials (username/password) for authentication');
  
  return {
    'Content-Type': 'application/json',
    'Authorization': `Basic ${credentials}`,
  };
};

/**
 * Get RITS v2 headers for bank list / account enquiry
 * Uses MERCHANT_ID, API_KEY, REQUEST_ID, REQUEST_TS, API_DETAILS_HASH (SHA512 of api_key + request_id + api_token)
 * @param {string} requestId - Unique request identifier
 * @returns {object} - Headers for RITS v2 API
 */
const getRitsV2BankListHeaders = (requestId) => {
  const { merchantId, apiKey, apiToken } = remita;
  if (!merchantId || !apiKey || !apiToken) {
    throw new ApiError(
      httpStatus.INTERNAL_SERVER_ERROR,
      'Remita RITS v2 credentials (merchantId, apiKey, apiToken) not configured. Required for bank list.'
    );
  }

  const hashString = apiKey + requestId + apiToken;
  const apiDetailsHash = crypto.createHash('sha512').update(hashString).digest('hex');
  const requestTs = new Date().toISOString();

  return {
    'Content-Type': 'application/json',
    MERCHANT_ID: merchantId,
    API_KEY: apiKey,
    REQUEST_ID: requestId,
    REQUEST_TS: requestTs,
    API_DETAILS_HASH: apiDetailsHash,
  };
};

/**
 * Fallback Nigerian bank list (CBN codes) when Remita API is unavailable.
 * Source: Common Remita/CBN bank codes. Use Remita live response when available.
 */
const FALLBACK_BANK_LIST = [
  { code: '044', name: 'Access Bank', bankCode: '044' },
  { code: '063', name: 'Access Bank (Diamond)', bankCode: '063' },
  { code: '050', name: 'Ecobank Nigeria', bankCode: '050' },
  { code: '084', name: 'Enterprise Bank', bankCode: '084' },
  { code: '070', name: 'Fidelity Bank', bankCode: '070' },
  { code: '011', name: 'First Bank of Nigeria', bankCode: '011' },
  { code: '214', name: 'First City Monument Bank', bankCode: '214' },
  { code: '058', name: 'Guaranty Trust Bank', bankCode: '058' },
  { code: '030', name: 'Heritage Bank', bankCode: '030' },
  { code: '301', name: 'Jaiz Bank', bankCode: '301' },
  { code: '082', name: 'Keystone Bank', bankCode: '082' },
  { code: '526', name: 'Parallex Bank', bankCode: '526' },
  { code: '076', name: 'Polaris Bank', bankCode: '076' },
  { code: '101', name: 'Providus Bank', bankCode: '101' },
  { code: '221', name: 'Stanbic IBTC Bank', bankCode: '221' },
  { code: '068', name: 'Standard Chartered Bank', bankCode: '068' },
  { code: '232', name: 'Sterling Bank', bankCode: '232' },
  { code: '100', name: 'Suntrust Bank', bankCode: '100' },
  { code: '032', name: 'Union Bank of Nigeria', bankCode: '032' },
  { code: '033', name: 'United Bank for Africa', bankCode: '033' },
  { code: '215', name: 'Unity Bank', bankCode: '215' },
  { code: '566', name: 'VFD Micro Finance Bank', bankCode: '566' },
  { code: '035', name: 'Wema Bank', bankCode: '035' },
  { code: '057', name: 'Zenith Bank', bankCode: '057' },
];

/**
 * Fetch list of banks from Remita Connect Gateway
 * GET .../interbank/transaction/bank/list with apiKey and secretKey headers
 * @returns {Promise<object>} - List of banks with their codes
 */
const fetchBankList = async () => { 
  const apiKey = remita.apiKey || remita.secretKey;
  const secretKey = remita.secretKey;
  if (!apiKey) {
    throw new ApiError(httpStatus.INTERNAL_SERVER_ERROR, 'Remita apiKey or secretKey not configured. Required for bank list.');
  }

  const base = (remita.baseUrl || DEMO_REMITA_BASE_URL).replace(/\/$/, '');
  const url = `${base}/services/connect-gateway/api/v1/interbank/transaction/bank/list`;

  try {
    const headers = {
      'Content-Type': 'application/json',
      apiKey,
      ...(secretKey && { secretKey }),
    };

    logger.info(`Fetching bank list from Connect Gateway: ${url}`);

    const response = await axios({
      method: 'get',
      url,
      headers,
      timeout: 30000,
      validateStatus: () => true,
    });

    const data = response.data;

    if (response.status >= 200 && response.status < 300) {
      if (data && (Array.isArray(data) || (data.status !== false && (data.data || data.response)))) {
        logger.info('Bank list fetched successfully from Connect Gateway');
        return formatBankListResponse(data);
      }
      if (data && (data.status === false || data.error)) {
        const msg = data.message || data.error || data.response || 'Bank list request failed';
        throw new ApiError(httpStatus.BAD_REQUEST, msg);
      }
      return formatBankListResponse(data);
    }

    const status = response.status;
    const useFallback = status === 404 || status === 405 || status >= 500;
    if (useFallback) {
      logger.warn(`Remita bank list returned ${status}; using fallback Nigerian bank list`);
      return {
        status: true,
        message: 'Banks loaded (fallback list — Remita API unavailable)',
        data: FALLBACK_BANK_LIST,
      };
    }

    const errorMessage =
      (typeof data === 'string' ? data : null) ||
      (data && (data.message || data.error || data.description)) ||
      `Remita API returned ${response.status}`;
    throw new ApiError(response.status || httpStatus.BAD_REQUEST, errorMessage);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('Remita fetchBankList error:', error.message);
    if (error.response) {
      const status = error.response.status;
      if (status === 404 || status === 405 || status >= 500) {
        logger.warn(`Remita bank list failed with ${status}; using fallback Nigerian bank list`);
        return {
          status: true,
          message: 'Banks loaded (fallback list — Remita API unavailable)',
          data: FALLBACK_BANK_LIST,
        };
      }
      const data = error.response.data;
      const msg =
        (typeof data === 'string' ? data : null) ||
        (data && (data.message || data.error)) ||
        `Remita API returned ${error.response.status}`;
      throw new ApiError(error.response.status || httpStatus.BAD_REQUEST, msg);
    }
    if (error.code === 'ECONNREFUSED' || error.code === 'ETIMEDOUT') {
      logger.warn('Remita API unreachable; using fallback Nigerian bank list');
      return {
        status: true,
        message: 'Banks loaded (fallback list — Remita API unreachable)',
        data: FALLBACK_BANK_LIST,
      };
    }
    throw new ApiError(httpStatus.INTERNAL_SERVER_ERROR, error.message || 'Failed to fetch bank list from Remita');
  }
};

/**
 * Format bank list response to standard format
 * Handles RITS v2 (response/data) and generic array/object formats
 */
const formatBankListResponse = (data) => {
  // If response is already an array
  if (Array.isArray(data)) {
    return {
      status: true,
      message: 'Banks fetched successfully',
      data,
    };
  }

  if (!data || typeof data !== 'object') {
    throw new ApiError(httpStatus.BAD_REQUEST, data?.message || 'Unexpected response format from Remita');
  }

  // RITS v2 / Connect Gateway: { status, data: { banks: [...] } } or { response: { banks: [...] } } etc
  let banksArray =
    (Array.isArray(data.data) && data.data) ||
    (Array.isArray(data.response) && data.response) ||
    (data.response && Array.isArray(data.response.banks) && data.response.banks) ||
    (data.response && Array.isArray(data.response.data) && data.response.data) ||
    (data.data && Array.isArray(data.data.banks) && data.data.banks);

  if (banksArray) {
    // Normalize bankCode/bankName -> code/name for consumers
    const normalized = banksArray.map((b) => ({
      code: b.code ?? b.bankCode ?? '',
      name: b.name ?? b.bankName ?? '',
    }));
    return {
      status: true,
      message: data.message || 'Banks fetched successfully',
      data: normalized,
    };
  }

  // If response has status and data already in expected shape
  if (data.status !== false && data.status !== undefined) {
    return data;
  }

  logger.warn('Unexpected Remita response format:', data);
  throw new ApiError(httpStatus.BAD_REQUEST, data?.message || 'Unexpected response format from Remita');
};

/**
 * Transform financial-format payload to non-financial integration API format
 * @param {object} payload - Financial format (batchPaymentIdentifier, paymentIdentifier, etc.)
 * @returns {object} Non-financial format (batchRef, transactionRef, originalAccountNumber, etc.)
 */
const transformToNonFinancialPayload = (payload) => {
  const firstTxn = payload.transactions?.[0];
  return {
    batchRef: payload.batchPaymentIdentifier || payload.batchRef,
    totalAmount: payload.totalAmount,
    sourceAccount: payload.sourceAccount,
    sourceAccountName: payload.sourceAccountName,
    sourceBankCode: payload.sourceBankCode,
    currency: payload.currency || 'NGN',
    sourceNarration: payload.sourceNarration || 'Bulk Transfer',
    originalAccountNumber: payload.sourceAccount || firstTxn?.originalPayerAccountNumber,
    originalBankCode: payload.sourceBankCode || firstTxn?.originalPayerBankCode,
    customReference: payload.customReference || payload.batchPaymentIdentifier || payload.batchRef,
    transactions: (payload.transactions || []).map((t) => ({
      amount: t.amount,
      transactionRef: t.transactionRef || t.paymentIdentifier,
      destinationAccount: t.destinationAccount,
      destinationAccountName: t.destinationAccountName,
      destinationBankCode: t.destinationBankCode,
      destinationNarration: t.destinationNarration || 'Bulk Transfer',
    })),
  };
};

/**
 * Initiate bulk payment - Connect Gateway integration API
 * POST .../integration/bulk/payment with Bearer token
 * @param {object} bulkPaymentData - Bulk payment payload (financial or non-financial format)
 * @returns {Promise<object>} - Remita API response
 */
const initiateBulkPayment = async (bulkPaymentData) => {
  const token = (await getRemitaBearerToken()).trim();
  const base = (remita.baseUrl || DEMO_REMITA_BASE_URL).replace(/\/$/, '');
  const url = `${base}/services/connect-gateway/api/v1/integration/bulk/payment`;

  const payload =
    bulkPaymentData.batchRef != null
      ? bulkPaymentData
      : transformToNonFinancialPayload(bulkPaymentData);

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  try {
    const { data } = await axios({
      method: 'post',
      url,
      headers,
      data: payload,
      timeout: 60000, 
    });

    if (!data || (data.status !== undefined && String(data.status) !== '00' && String(data.status) !== '0')) {
      throw new ApiError(httpStatus.BAD_REQUEST, data?.message || data?.responseMsg || 'Bulk payment initiation failed');
    }

    return data;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('Remita initiateBulkPayment error:', error?.response?.data || error);
    if (error.response) {
      const msg =
        error.response.data?.message ||
        error.response.data?.responseMsg ||
        (typeof error.response.data === 'object' ? JSON.stringify(error.response.data) : String(error.response.data));
      throw new ApiError(error.response.status || httpStatus.BAD_REQUEST, msg || 'Bulk payment initiation failed');
    }
    throw new ApiError(httpStatus.INTERNAL_SERVER_ERROR, 'Error initiating bulk payment with Remita');
  }
};

/**
 * Initiate bulk fund transfer - Connect Gateway integration API
 * POST .../integration/bulk/payment with Bearer token
 * @param {object} payload - Financial format from buildConnectGatewayBulkPayload (will be transformed)
 * @param {object} [options] - Optional { bearerToken } to use org-specific token
 * @returns {Promise<object>} - Remita API response 
 */
const initiateBulkFundTransfer = async (payload, options = {}) => {

  // console.log('Remita initiateBulkFundTransfer payload:',(payload));
  const token = options.bearerToken
    ? String(options.bearerToken).trim()
    : (await getRemitaBearerToken()).trim();
  const base = (remita.baseUrl || DEMO_REMITA_BASE_URL).replace(/\/$/, '');
  const url = `${base}/api/v1/integration/bulk/payment`;

  const nonFinancialPayload = transformToNonFinancialPayload(payload);

  console.log('[Remita] POST connect-gateway bulk initiate', {
    url,
    transactions: nonFinancialPayload.transactions?.length ?? 0,
    batchRef: nonFinancialPayload.batchRef || 'n/a',
    bearerChars: String(token).length,
    usingOrgToken: Boolean(options.bearerToken),
  });

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  try {
    logger.info(
      `Remita initiateBulkFundTransfer request: ${nonFinancialPayload.transactions?.length || 0} transaction(s), batchRef=${nonFinancialPayload.batchRef || 'n/a'}`
    );

    const { data } = await axios({
      method: 'post',
      url,
      headers,
      data: nonFinancialPayload,
      timeout: 90000,
    });

    console.log('[Remita] bulk initiate response', {
      httpOk: true,
      status: data?.status ?? data?.data?.status,
      batchRef: data?.batchRef || data?.data?.batchPaymentIdentifier || nonFinancialPayload.batchRef,
    });

    // console.log('Remita initiateBulkFundTransfer data:', data);

    logger.info('Remita bulk fund transfer initiated:', data?.batchRef || data?.data?.batchRef || data);
    // console.log('Remita bulk fund transfer initiated 001:', data?.batchRef || data?.data?.batchRef || data);
    return data;
  } catch (error) {
    logger.error('Remita initiateBulkFundTransfer error:', error?.response?.data || error.message);
    // logger.error('Remita initiateBulkFundTransfer error Exact Response:', JSON.stringify(error.response.data));
    if (error.response) {
      const msg =
        error.response.data?.message ||
        error.response.data?.responseMsg ||
        error.response.data?.error ||
        error.response.data?.description ||
        (typeof error.response.data === 'object' ? JSON.stringify(error.response.data) : String(error.response.data));
        logger.error('Remita initiateBulkFundTransfer error Exact Response:', JSON.stringify(error.response.data));
      throw new ApiError(error.response.status || httpStatus.BAD_REQUEST, msg || 'Bulk fund transfer initiation failed');
    }
    throw new ApiError(httpStatus.INTERNAL_SERVER_ERROR, error.message || 'Error initiating bulk fund transfer with Remita');
  }
}; 

/**
 * Test bulk fund transfer - Connect Gateway integration API (same base as status/details)
 * POST .../integration/bulk/payment with Bearer token
 * Doc: api-demo.systemspecsng.com - profiled test account: Bank 058, Account 0581426964
 * @returns {Promise<object>} Remita API response
 */
const testBulkFundTransfer = async () => {
  const token = (await getRemitaBearerToken()).trim();
  const base = (remita.baseUrl || DEMO_REMITA_BASE_URL).replace(/\/$/, '');
  const url = `${base}/services/connect-gateway/api/v1/integration/bulk/payment`;

  const ts = Date.now();
  const rnd = () => Math.floor(100000 + Math.random() * 900000);
  const batchRef = `${ts}${rnd()}`;
  const customRef = `${ts}${rnd()}`;

  const payload = {
    batchRef,
    totalAmount: 4500,
    sourceAccount: '0581426964',
    sourceAccountName: 'ABC',
    sourceBankCode: '058',
    currency: 'NGN',
    sourceNarration: 'Bulk Transfer',
    originalAccountNumber: '0581426964',
    originalBankCode: '058',
    customReference: customRef,
    transactions: [
      { amount: 2500, transactionRef: `${ts}1${rnd()}`, destinationAccount: '0037475942', destinationAccountName: 'Kelvin John', destinationBankCode: '058', destinationNarration: 'Bulk Transfer' },
      { amount: 1500, transactionRef: `${ts}2${rnd()}`, destinationAccount: '0037475942', destinationAccountName: 'Martin John', destinationBankCode: '058', destinationNarration: 'Bulk Transfer' },
      { amount: 500, transactionRef: `${ts}3${rnd()}`, destinationAccount: '0037475942', destinationAccountName: 'Mike John', destinationBankCode: '058', destinationNarration: 'Bulk Transfer' },
    ],
  };

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  try {
    logger.info(`Remita test bulk fund transfer (non-financial): ${url}`);
    const response = await axios({
      method: 'post',
      url,
      headers,
      data: payload,
      timeout: 60000,
      validateStatus: () => true,
    });

    const data = response.data;
    logger.info('Remita test bulk fund transfer response:', response.status, data?.status || data?.message);

    if (response.status >= 200 && response.status < 300) {
      return data;
    }

    const msg = typeof data === 'object' ? (data.message || data.error || JSON.stringify(data)) : String(data);
    throw new ApiError(response.status || httpStatus.BAD_REQUEST, msg || 'Test bulk fund transfer failed');
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('Remita testBulkFundTransfer error:', error?.response?.data || error.message);
    if (error.response) {
      const msg =
        error.response.data?.message ||
        error.response.data?.error ||
        JSON.stringify(error.response.data);
      throw new ApiError(error.response.status || httpStatus.BAD_REQUEST, msg || 'Test bulk fund transfer failed');
    }
    throw new ApiError(httpStatus.INTERNAL_SERVER_ERROR, error.message || 'Error during test bulk fund transfer');
  }
};  

/**
 * Query bulk transaction status - non-financial integration API
 * GET .../integration/bulk/payment/status/{bulkReference}
 * @param {string} bulkReference - Batch reference (batchRef from initiate)
 * @returns {Promise<object>} Remita response
 */
const queryBulkTransactionStatus = async (bulkReference) => {
  const token = await getRemitaBearerToken();
  const base = (remita.baseUrl || DEMO_REMITA_BASE_URL).replace(/\/$/, '');
  const url = `${base}/services/connect-gateway/api/v1/integration/bulk/payment/status/${bulkReference}`;
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  try {
    const { data } = await axios({
      method: 'get',
      url,
      headers,
      timeout: 15000,
    });

    return data;
  } catch (error) {
    logger.error('Remita queryBulkTransactionStatus error:', error?.response?.data || error.message);
    if (error.response) {
      const msg =
        error.response.data?.message ||
        error.response.data?.error ||
        JSON.stringify(error.response.data);
      throw new ApiError(error.response.status || httpStatus.BAD_REQUEST, msg || 'Failed to query batch status');
    }
    throw new ApiError(httpStatus.INTERNAL_SERVER_ERROR, error.message || 'Error querying batch status from Remita');
  }
}; 

/**
 * Get bulk transaction detail - non-financial integration API
 * GET .../integration/bulk/payment/details/{bulkReference}
 * @param {string} bulkReference - Batch reference (batchRef from initiate)
 * @param {object} [options] - Optional { bearerToken, page, size } for org token and pagination
 * @returns {Promise<object>} Remita response with transaction list
 */
const getBulkTransactionDetail = async (bulkReference, options = {}) => {
  const token = options.bearerToken
    ? String(options.bearerToken).trim()
    : (await getRemitaBearerToken()).trim();
  const base = (remita.baseUrl || DEMO_REMITA_BASE_URL).replace(/\/$/, '');
  let url = `${base}/services/connect-gateway/api/v1/integration/bulk/payment/details/${bulkReference}`;
  const params = {};
  if (options.page != null) params.page = options.page;
  if (options.size != null) params.size = options.size;
  if (Object.keys(params).length > 0) {
    url += '?' + new URLSearchParams(params).toString();
  }
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  try {
    const { data } = await axios({
      method: 'get',
      url,
      headers,
      timeout: 15000,
    });

    return data;
  } catch (error) {
    logger.error('Remita getBulkTransactionDetail error:', error?.response?.data || error.message);
    if (error.response) {
      const msg =
        error.response.data?.message ||
        error.response.data?.error ||
        JSON.stringify(error.response.data);
      throw new ApiError(error.response.status || httpStatus.BAD_REQUEST, msg || 'Failed to get bulk transaction detail');
    }
    throw new ApiError(httpStatus.INTERNAL_SERVER_ERROR, error.message || 'Error fetching bulk transaction detail from Remita');
  }
};

/**
 * Fetch all transactions from bulk detail (handles pagination)
 * @param {string} bulkReference - Batch reference
 * @param {object} [options] - Optional { bearerToken }
 * @returns {Promise<Array>} All transactions from the bulk batch
 */
const getAllBulkTransactionDetails = async (bulkReference, options = {}) => {
  const allTransactions = [];
  let page = 0;
  const pageSize = 100;
  let totalPages = 1;

  do {
    const response = await getBulkTransactionDetail(bulkReference, { ...options, page, size: pageSize });
    const data = response?.data ?? response;
    const transactions = data?.transactions ?? [];
    const pagination = data?.pagination ?? {};

    allTransactions.push(...transactions);
    totalPages = pagination.totalPages ?? 1;
    page += 1;
  } while (page < totalPages);

  return allTransactions;
};

/**
 * Get single payment detail within a bulk batch - Connect Gateway integration API
 * GET .../integration/bulk/payment/single/detail/{bulkReference}/{paymentIdentifier}
 * @param {string} bulkReference - Batch reference (batchRef from initiate)
 * @param {string} paymentIdentifier - Transaction ref / payment identifier for the single item
 * @returns {Promise<object>} Remita response for that single transaction
 */
const getBulkSinglePaymentDetail = async (bulkReference, paymentIdentifier) => {
  const token = await getRemitaBearerToken();
  const base = (remita.baseUrl || DEMO_REMITA_BASE_URL).replace(/\/$/, '');
  const url = `${base}/services/connect-gateway/api/v1/integration/bulk/payment/single/detail/${encodeURIComponent(bulkReference)}/${encodeURIComponent(paymentIdentifier)}`;
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  try {
    const { data } = await axios({
      method: 'get',
      url,
      headers,
      timeout: 15000,
    });

    return data;
  } catch (error) {
    logger.error('Remita getBulkSinglePaymentDetail error:', error?.response?.data || error.message);
    if (error.response) {
      const msg =
        error.response.data?.message ||
        error.response.data?.error ||
        JSON.stringify(error.response.data);
      throw new ApiError(error.response.status || httpStatus.BAD_REQUEST, msg || 'Failed to get single payment detail');
    }
    throw new ApiError(httpStatus.INTERNAL_SERVER_ERROR, error.message || 'Error fetching single payment detail from Remita');
  }
};

/**
 * Verify transaction status
 * @param {string} transactionReference - Transaction reference to verify
 * @returns {Promise<object>} - Transaction status from Remita
 */
const verifyTransaction = async (transactionReference) => {
  try {
    // Use v3 headers (username/password) for connect-gateway API
    const headers = getRemitaV3Headers();
    
    const { data } = await axios({
      method: 'get',
      url: `${remita.baseUrl || DEMO_REMITA_BASE_URL}/services/connect-gateway/api/v1/interbank/transaction/${transactionReference}/status`,
      headers,
    });

    if (!data || !data.status) {
      throw new ApiError(httpStatus.BAD_REQUEST, data?.message || 'Transaction verification failed');
    }

    return data;
  } catch (error) {
    logger.error('Remita verifyTransaction error:', error);
    if (error.response) {
      throw new ApiError(
        error.response.status || httpStatus.BAD_REQUEST,
        error.response.data?.message || 'Transaction verification failed'
      );
    }
    throw new ApiError(httpStatus.INTERNAL_SERVER_ERROR, 'Error verifying transaction with Remita');
  }
};

/**
 * Get transaction history
 * @param {object} queryParams - Query parameters (dateFrom, dateTo, etc.)
 * @returns {Promise<object>} - Transaction history from Remita
 */
const getTransactionHistory = async (queryParams = {}) => {
  try {
    // Use v3 headers (username/password) for connect-gateway API
    const headers = getRemitaV3Headers();
    
    const { data } = await axios({
      method: 'get',
      url: `${remita.baseUrl || DEMO_REMITA_BASE_URL}/services/connect-gateway/api/v1/interbank/transaction/history`,
      headers,
      params: queryParams,
    });

    if (!data || !data.status) {
      throw new ApiError(httpStatus.BAD_REQUEST, data?.message || 'Failed to fetch transaction history');
    }

    return data;
  } catch (error) {
    logger.error('Remita getTransactionHistory error:', error);
    if (error.response) {
      throw new ApiError(
        error.response.status || httpStatus.BAD_REQUEST,
        error.response.data?.message || 'Failed to fetch transaction history'
      );
    }
    throw new ApiError(httpStatus.INTERNAL_SERVER_ERROR, 'Error fetching transaction history from Remita');
  }
};

module.exports = {
  fetchBankList,
  getRemitaBearerToken,
  getRemitaBearerTokenForOrganisation,
  initiateBulkPayment,
  initiateBulkFundTransfer,
  testBulkFundTransfer,
  queryBulkTransactionStatus,
  getBulkTransactionDetail,
  getAllBulkTransactionDetails,
  getBulkSinglePaymentDetail,
  verifyTransaction,
  getTransactionHistory,
  generateRemitaSignature,
  getRemitaHeaders,
  getRemitaV3Headers,
};