const httpStatus = require('http-status');
const ApiError = require('../utils/ApiError');
const logger = require('../config/logger');
const bankMappingService = require('./bankMapping.service');
const { Organisation } = require('../models/organisation.model');

/**
 * Generate unique payment identifier
 * Format: {timestamp}-{paymentId}-{random}
 * @param {number} paymentId - Payment ID
 * @returns {string} Unique payment identifier
 */
const generatePaymentIdentifier = (paymentId) => {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `${timestamp}-${paymentId}-${random}`;
};

/**
 * Generate unique payment identifier from beneficiary (when payment doesn't exist yet)
 * Format: {timestamp}-B{beneficiaryId}-{random}
 * @param {number} beneficiaryId - Beneficiary ID
 * @returns {string} Unique payment identifier
 */
const generatePaymentIdentifierFromBeneficiary = (beneficiaryId) => {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `${timestamp}-B${beneficiaryId}-${random}`;
};

/** Remita account name: prefer accountName, fall back to fullName when present in DB. */
const getBeneficiaryAccountName = (beneficiary) => {
  if (!beneficiary) return null;
  const accountName = beneficiary.accountName != null ? String(beneficiary.accountName).trim() : '';
  if (accountName) return accountName;
  const fullName = beneficiary.fullName != null ? String(beneficiary.fullName).trim() : '';
  return fullName || null;
};

/**
 * Validate payment data before building payload
 * @param {Object} payment - Payment record with beneficiary
 * @param {Object} organisation - Organisation record
 * @returns {Object} Validation result
 */
const validatePaymentData = (payment, organisation) => {
  const errors = [];

  // Validate beneficiary data
  if (!payment.beneficiary) {
    errors.push(`Payment ${payment.id}: Beneficiary data missing`);
  } else {
    const beneficiary = payment.beneficiary;
    if (!beneficiary.accountNo) {
      errors.push(`Payment ${payment.id}: Beneficiary account number missing`);
    }
    if (!getBeneficiaryAccountName(beneficiary)) {
      errors.push(`Payment ${payment.id}: Beneficiary account name missing`);
    }
    if (!beneficiary.bankCode && !beneficiary.bankName) {
      errors.push(`Payment ${payment.id}: Beneficiary bank code or bank name missing`);
    }
  }

  // Validate organisation data
  if (!organisation) {
    errors.push('Organisation data missing');
  } else {
    if (!organisation.accountNo) {
      errors.push('Organisation account number missing');
    }
    if (!organisation.accountName) {
      errors.push('Organisation account name missing');
    }
    if (!organisation.bankName && !organisation.remitaBankCode) {
      errors.push('Organisation bank name or Remita bank code missing');
    }
  }

  // Validate payment amount
  if (!payment.amount || parseFloat(payment.amount) <= 0) {
    errors.push(`Payment ${payment.id}: Invalid payment amount`);
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
};

/**
 * Validate beneficiary data (for building payload without existing payments)
 * @param {Object} beneficiary - Beneficiary record
 * @param {Object} organisation - Organisation record
 * @param {number} amount - Payment amount
 * @returns {Object} Validation result
 */
const validateBeneficiaryData = (beneficiary, organisation, amount) => {
  const errors = [];

  if (!beneficiary) {
    errors.push('Beneficiary data missing');
    return { isValid: false, errors };
  }

  if (!beneficiary.accountNo) {
    errors.push(`Beneficiary ${beneficiary.id}: Account number missing`);
  }
  if (!getBeneficiaryAccountName(beneficiary)) {
    errors.push(`Beneficiary ${beneficiary.id}: Account name missing`);
  }
  if (!beneficiary.bankCode && !beneficiary.bankName) {
    errors.push(`Beneficiary ${beneficiary.id}: Bank code or bank name missing`);
  }

  if (!organisation) {
    errors.push('Organisation data missing');
  } else {
    if (!organisation.accountNo) {
      errors.push('Organisation account number missing');
    }
    if (!organisation.accountName) {
      errors.push('Organisation account name missing');
    }
    if (!organisation.bankName && !organisation.remitaBankCode) {
      errors.push('Organisation bank name or Remita bank code missing');
    }
  }

  if (!amount || parseFloat(amount) <= 0) {
    errors.push(`Beneficiary ${beneficiary.id}: Invalid payment amount`);
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
};

/**
 * Build bulk payment payload for Remita API
 * @param {Array<Payment>} payments - Array of payment records with beneficiary data
 * @param {Object} organisation - Organisation record with bank details
 * @param {Object} relief - Relief record (optional, for narration)
 * @returns {Promise<Object>} Remita bulk payment payload
 */
const buildBulkPaymentPayload = async (payments, organisation, relief = null) => {
  if (!payments || payments.length === 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'No payments provided');
  }

  if (!organisation) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Organisation data is required');
  }

  logger.info(`Building bulk payment payload for ${payments.length} payments`);

  // Get organisation bank code
  let organisationBankCode = organisation.remitaBankCode;
  if (!organisationBankCode && organisation.bankName) {
    organisationBankCode = await bankMappingService.getRemitaBankCode(organisation.bankName);
    if (!organisationBankCode) {
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        `Organisation bank "${organisation.bankName}" not found in Remita bank list. Please sync banks first.`
      );
    }
  }

  if (!organisationBankCode) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Organisation Remita bank code is required. Please set organisation bank details.'
    );
  }

  // Batch get bank codes only for beneficiaries without bankCode
  const beneficiaryBankNames = payments
    .filter(p => p.beneficiary && !p.beneficiary.bankCode)
    .map(p => p.beneficiary.bankName)
    .filter(Boolean);
  const bankCodeMap = await bankMappingService.batchGetRemitaBankCodes(beneficiaryBankNames);

  const paymentItems = [];
  const errors = [];
  const skippedPayments = [];
  const mappedBeneficiaries = [];

  for (const payment of payments) {
    const validation = validatePaymentData(payment, organisation);
    if (!validation.isValid) {
      errors.push(...validation.errors);
      skippedPayments.push(payment.id);
      continue;
    }

    const beneficiary = payment.beneficiary;
    let beneficiaryBankCode = beneficiary.bankCode;
    if (!beneficiaryBankCode && beneficiary.bankName) {
      beneficiaryBankCode = bankCodeMap.get(beneficiary.bankName);
      if (beneficiaryBankCode && beneficiary.id) {
        mappedBeneficiaries.push({ beneficiaryId: beneficiary.id, bankCode: beneficiaryBankCode });
      }
    }

    if (!beneficiaryBankCode) {
      const error = `Payment ${payment.id}: Beneficiary bank "${beneficiary.bankName || 'unknown'}" not found in Remita bank list`;
      errors.push(error);
      skippedPayments.push(payment.id);
      logger.warn(error);
      continue;
    }

    // Generate payment identifier
    const paymentIdentifier = generatePaymentIdentifier(payment.id);

    // Build narration
    const narration = relief
      ? `Payment for ${relief.title || 'Relief'} - Payment ID: ${payment.id}`
      : `Bulk Transfer - Payment ID: ${payment.id}`;

    // Convert amount to kobo (smallest currency unit for Naira)
    // Remita expects amount in kobo for NGN
    const amountInKobo = Math.round(parseFloat(payment.amount) * 100);

    // Build payment item
    const paymentItem = {
      amount: amountInKobo,
      paymentIdentifier,
      destinationAccount: beneficiary.accountNo,
      destinationAccountName: getBeneficiaryAccountName(beneficiary),
      destinationBankCode: beneficiaryBankCode,
      destinationNarration: narration,
      originalPayerAccountNumber: organisation.accountNo,
      originalPayerBankCode: organisationBankCode,
      originalPayerName: organisation.accountName,
    };

    paymentItems.push(paymentItem);

    // Store payment identifier in payment metadata for tracking
    if (!payment.metadata) {
      payment.metadata = {};
    }
    payment.metadata.remitaPaymentIdentifier = paymentIdentifier;
    payment.metadata.remitaDestinationBankCode = beneficiaryBankCode;
    payment.metadata.remitaOrganisationBankCode = organisationBankCode;
  }

  if (paymentItems.length === 0) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `No valid payments to process. Errors: ${errors.join('; ')}`
    );
  }

  if (errors.length > 0) {
    logger.warn(`Bulk payment payload built with ${errors.length} errors. ${paymentItems.length} valid payments, ${skippedPayments.length} skipped.`);
  }

  // Build final payload
  const payload = {
    sourceAccount: organisation.accountNo,
    sourceBankCode: organisationBankCode,
    sourceAccountName: organisation.accountName,
    currency: 'NGN', // Default to NGN, can be made configurable
    batchReference: `BATCH-${Date.now()}-${Math.random().toString(36).substring(2, 9).toUpperCase()}`,
    totalAmount: paymentItems.reduce((sum, item) => sum + item.amount, 0),
    paymentList: paymentItems,
  };

  logger.info(
    `Bulk payment payload built: ${paymentItems.length} payments, total amount: ${payload.totalAmount / 100} NGN`
  );

  return {
    payload,
    summary: {
      totalPayments: payments.length,
      validPayments: paymentItems.length,
      skippedPayments: skippedPayments.length,
      errors: errors.length > 0 ? errors : null,
      skippedPaymentIds: skippedPayments,
    },
    mappedBeneficiaries,
  };
};

/**
 * Build bulk payment payload for Remita Connect Gateway (interbank/bulk/fund-transfer)
 * Format: batchPaymentIdentifier, totalAmount (Naira), sourceAccount, transactions[], etc.
 * @param {Array<Payment>} payments - Payment records with beneficiary data
 * @param {Object} organisation - Organisation record with bank details
 * @param {Object} relief - Relief record (optional, for narration)
 * @param {string} [batchPaymentIdentifier] - Optional batch ref; auto-generated if omitted
 * @returns {Promise<Object>} { payload, summary }
 */
const buildConnectGatewayBulkPayload = async (payments, organisation, relief = null, batchPaymentIdentifier = null) => {
  if (!payments || payments.length === 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'No payments provided');
  }

  if (!organisation) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Organisation data is required');
  }

  logger.info(`Building Connect Gateway bulk payload for ${payments.length} payments`);

  let organisationBankCode = organisation.remitaBankCode;
  if (!organisationBankCode && organisation.bankName) {
    organisationBankCode = await bankMappingService.getRemitaBankCode(organisation.bankName);
    if (!organisationBankCode) {
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        `Organisation bank "${organisation.bankName}" not found in Remita bank list. Please sync banks first.`
      );
    }
  }

  if (!organisationBankCode) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Organisation Remita bank code is required. Please set organisation bank details.'
    );
  }

  const beneficiaryBankNames = payments
    .filter(p => p.beneficiary && !p.beneficiary.bankCode)
    .map(p => p.beneficiary.bankName)
    .filter(Boolean);
  const bankCodeMap = await bankMappingService.batchGetRemitaBankCodes(beneficiaryBankNames);

  const transactions = [];
  const errors = [];
  const skippedPaymentIds = [];
  const mappedBeneficiaries = [];

  for (const payment of payments) {
    const validation = validatePaymentData(payment, organisation);
    if (!validation.isValid) {
      errors.push(...validation.errors);
      skippedPaymentIds.push(payment.id);
      continue;
    }

    const beneficiary = payment.beneficiary;
    let beneficiaryBankCode = beneficiary.bankCode;
    if (!beneficiaryBankCode && beneficiary.bankName) {
      beneficiaryBankCode = bankCodeMap.get(beneficiary.bankName);
      if (beneficiaryBankCode && beneficiary.id) {
        mappedBeneficiaries.push({ beneficiaryId: beneficiary.id, bankCode: beneficiaryBankCode });
      }
    }

    if (!beneficiaryBankCode) {
      errors.push(`Payment ${payment.id}: Beneficiary bank "${beneficiary.bankName || 'unknown'}" not found`);
      skippedPaymentIds.push(payment.id);
      continue;
    }

    const paymentIdentifier = generatePaymentIdentifier(payment.id);
    const amount = Math.round(parseFloat(payment.amount) * 100) / 100; // Naira, 2 decimals
    const narration = relief
      ? `Payment for ${relief.title || 'Relief'} - Payment ID: ${payment.id}`
      : `Bulk Transfer - Payment ID: ${payment.id}`;

    transactions.push({
      amount,
      paymentIdentifier,
      destinationAccount: beneficiary.accountNo,
      destinationAccountName: getBeneficiaryAccountName(beneficiary),
      destinationBankCode: beneficiaryBankCode,
      destinationNarration: narration,
      originalPayerAccountNumber: organisation.accountNo,
      originalPayerBankCode: organisationBankCode,
      originalPayerName: organisation.accountName,
    });

    if (!payment.metadata) payment.metadata = {};
    payment.metadata.remitaPaymentIdentifier = paymentIdentifier;
    payment.metadata.remitaDestinationBankCode = beneficiaryBankCode;
    payment.metadata.remitaOrganisationBankCode = organisationBankCode;
  }

  if (transactions.length === 0) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `No valid payments to process. Errors: ${errors.join('; ')}`
    );
  }

  const totalAmount = transactions.reduce((sum, t) => sum + t.amount, 0);
  const batchRef =
    batchPaymentIdentifier ||
    `${Date.now()}${Math.random().toString(36).substring(2, 10)}`;

  const payload = {
    batchPaymentIdentifier: batchRef,
    totalAmount,
    sourceAccount: organisation.accountNo,
    sourceBankCode: organisationBankCode,
    sourceAccountName: organisation.accountName,
    currency: 'NGN',
    sourceNarration: relief ? `Relief: ${relief.title || relief.id}` : 'Bulk Transfer',
    customReference: batchRef,
    approval: false,
    payByTransfer: false,
    transactions,
  };

  logger.info(
    `Connect Gateway payload: ${transactions.length} transactions, total ${totalAmount} NGN, batch ${batchRef}`
  );

  return {
    payload,
    summary: {
      totalPayments: payments.length,
      validPayments: transactions.length,
      skippedPayments: skippedPaymentIds.length,
      errors: errors.length > 0 ? errors : null,
      skippedPaymentIds,
    },
    mappedBeneficiaries,
  };
};

/**
 * Build Connect Gateway bulk payload from beneficiaries (no existing payments).
 * Used when calling Remita first, then creating Payment records from the response.
 * @param {Array<Beneficiary>} beneficiaries - Beneficiary records with accountNo, accountName, bankName/bankCode
 * @param {Object} organisation - Organisation record with bank details
 * @param {Object} relief - Relief record (optional, for narration)
 * @param {number} amountPerBeneficiary - Amount in Naira per beneficiary
 * @returns {Promise<Object>} { payload, identifierToBeneficiary: Map<paymentIdentifier, {beneficiaryId, amount}>, summary, mappedBeneficiaries }
 */
const buildConnectGatewayBulkPayloadFromBeneficiaries = async (beneficiaries, organisation, relief = null, amountPerBeneficiary) => {
  if (!beneficiaries || beneficiaries.length === 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'No beneficiaries provided');
  }

  if (!organisation) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Organisation data is required');
  }

  if (!amountPerBeneficiary || parseFloat(amountPerBeneficiary) <= 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid amount per beneficiary');
  }

  logger.info(`Building Connect Gateway bulk payload from ${beneficiaries.length} beneficiaries`);

  let organisationBankCode = organisation.remitaBankCode;
  if (!organisationBankCode && organisation.bankName) {
    organisationBankCode = await bankMappingService.getRemitaBankCode(organisation.bankName);
    if (!organisationBankCode) {
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        `Organisation bank "${organisation.bankName}" not found in Remita bank list. Please sync banks first.`
      );
    }
  }

  if (!organisationBankCode) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Organisation Remita bank code is required. Please set organisation bank details.'
    );
  }

  const beneficiaryBankNames = beneficiaries
    .filter(b => !b.bankCode && b.bankName)
    .map(b => b.bankName)
    .filter(Boolean);
  const bankCodeMap = await bankMappingService.batchGetRemitaBankCodes(beneficiaryBankNames);

  const transactions = [];
  const errors = [];
  const skippedBeneficiaryIds = [];
  const mappedBeneficiaries = [];
  const identifierToBeneficiary = new Map();

  const amount = Math.round(parseFloat(amountPerBeneficiary) * 100) / 100;

  for (const beneficiary of beneficiaries) {
    const validation = validateBeneficiaryData(beneficiary, organisation, amountPerBeneficiary);
    if (!validation.isValid) {
      errors.push(...validation.errors);
      skippedBeneficiaryIds.push(beneficiary.id);
      continue;
    }

    let beneficiaryBankCode = beneficiary.bankCode;
    if (!beneficiaryBankCode && beneficiary.bankName) {
      beneficiaryBankCode = bankCodeMap.get(beneficiary.bankName);
      if (beneficiaryBankCode && beneficiary.id) {
        mappedBeneficiaries.push({ beneficiaryId: beneficiary.id, bankCode: beneficiaryBankCode });
      }
    }

    if (!beneficiaryBankCode) {
      errors.push(`Beneficiary ${beneficiary.id}: Bank "${beneficiary.bankName || 'unknown'}" not found`);
      skippedBeneficiaryIds.push(beneficiary.id);
      continue;
    }

    const paymentIdentifier = generatePaymentIdentifierFromBeneficiary(beneficiary.id);
    const narration = relief
      ? `Payment for ${relief.title || 'Relief'} - Beneficiary: ${beneficiary.id}`
      : `Bulk Transfer - Beneficiary: ${beneficiary.id}`;

    transactions.push({
      amount,
      paymentIdentifier,
      destinationAccount: beneficiary.accountNo,
      destinationAccountName: getBeneficiaryAccountName(beneficiary),
      destinationBankCode: beneficiaryBankCode,
      destinationNarration: narration,
      originalPayerAccountNumber: organisation.accountNo,
      originalPayerBankCode: organisationBankCode,
      originalPayerName: organisation.accountName,
    });

    identifierToBeneficiary.set(paymentIdentifier, { beneficiaryId: beneficiary.id, amount });
  }

  if (transactions.length === 0) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `No valid beneficiaries to process. Errors: ${errors.join('; ')}`
    );
  }

  const totalAmount = transactions.reduce((sum, t) => sum + t.amount, 0);
  const batchRef = `${Date.now()}${Math.random().toString(36).substring(2, 10)}`;

  const payload = {
    batchPaymentIdentifier: batchRef,
    totalAmount,
    sourceAccount: organisation.accountNo,
    sourceBankCode: organisationBankCode,
    sourceAccountName: organisation.accountName,
    currency: 'NGN',
    sourceNarration: relief ? `Relief: ${relief.title || relief.id}` : 'Bulk Transfer',
    customReference: batchRef,
    approval: false,
    payByTransfer: false,
    transactions,
  };

  logger.info(
    `Connect Gateway payload (from beneficiaries): ${transactions.length} transactions, total ${totalAmount} NGN, batch ${batchRef}`
  );

  return {
    payload,
    identifierToBeneficiary,
    summary: {
      totalBeneficiaries: beneficiaries.length,
      validPayments: transactions.length,
      skippedPayments: skippedBeneficiaryIds.length,
      errors: errors.length > 0 ? errors : null,
      skippedBeneficiaryIds,
    },
    mappedBeneficiaries,
  };
};

/**
 * Build single payment payload (for individual processing if needed)
 * @param {Object} payment - Payment record with beneficiary
 * @param {Object} organisation - Organisation record
 * @param {Object} relief - Relief record (optional)
 * @returns {Promise<Object>} Single payment payload
 */
const buildSinglePaymentPayload = async (payment, organisation, relief = null) => {
  const result = await buildBulkPaymentPayload([payment], organisation, relief);
  return {
    payload: result.payload.paymentList[0],
    summary: result.summary,
  };
};

/**
 * Validate and prepare payments for bulk processing
 * Groups payments by relief and validates all required data
 * @param {Array<Payment>} payments - Array of payment records
 * @param {number} organisationId - Organisation ID
 * @returns {Promise<Object>} Prepared payments grouped by relief
 */
const preparePaymentsForBulkProcessing = async (payments, organisationId) => {
  if (!payments || payments.length === 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'No payments provided');
  }

  // Fetch organisation with bank details
  const organisation = await Organisation.findByPk(organisationId, {
    attributes: ['id', 'name', 'bankName', 'accountNo', 'accountName', 'remitaBankCode'],
  });

  if (!organisation) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Organisation not found');
  }

  // Validate organisation has bank details
  if (!organisation.accountNo || !organisation.accountName) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Organisation bank account details are required. Please update organisation with bank information.'
    );
  }

  // Group payments by reliefId
  const paymentsByRelief = {};
  for (const payment of payments) {
    const reliefId = payment.reliefId;
    if (!paymentsByRelief[reliefId]) {
      paymentsByRelief[reliefId] = [];
    }
    paymentsByRelief[reliefId].push(payment);
  }

  return {
    organisation,
    paymentsByRelief,
    totalPayments: payments.length,
    totalReliefs: Object.keys(paymentsByRelief).length,
  };
};

module.exports = {
  buildBulkPaymentPayload,
  buildConnectGatewayBulkPayload,
  buildConnectGatewayBulkPayloadFromBeneficiaries,
  buildSinglePaymentPayload,
  preparePaymentsForBulkProcessing,
  generatePaymentIdentifier,
  generatePaymentIdentifierFromBeneficiary,
  validatePaymentData,
  validateBeneficiaryData,
};

