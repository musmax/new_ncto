const logger = require('../config/logger');

/**
 * Mock Payment Gateway Service
 * 
 * This is a mock implementation that credits the beneficiary's accountBalance directly.
 * When you integrate a real payment gateway (Paystack, Flutterwave, etc.),
 * replace the processPayment function with the actual gateway API call.
 * 
 * The function signature should remain the same for easy swapping.
 */

/**
 * Process payment through payment gateway
 * @param {Object} paymentData - Payment data
 * @param {number} paymentData.beneficiaryId - Beneficiary ID
 * @param {number} paymentData.amount - Payment amount
 * @param {string} paymentData.accountNo - Bank account number
 * @param {string} paymentData.bankName - Bank name
 * @param {string} paymentData.accountName - Account name
 * @param {string} paymentData.currency - Currency code
 * @returns {Promise<Object>} Payment result
 */
const processPayment = async (paymentData) => {
  const { beneficiaryId, amount, accountNo, bankName, accountName, currency } = paymentData;

  try {
    // Simulate API call delay (real gateways take 1-3 seconds)
    await new Promise(resolve => setTimeout(resolve, 1000 + Math.random() * 2000));

    // Mock success/failure (90% success rate for testing)
    // In production, this would be the actual gateway response
    const success = Math.random() > 0.1;

    if (success) {
      // Generate mock transaction reference
      const transactionReference = `TXN-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
      const externalTransactionId = `EXT-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;

      logger.info(`Mock payment successful for beneficiary ${beneficiaryId}: ${transactionReference}`);

      return {
        success: true,
        transactionReference,
        externalTransactionId,
        status: 'success',
        message: 'Payment processed successfully',
        metadata: {
          gateway: 'mock',
          processedAt: new Date().toISOString(),
          accountNo,
          bankName,
          accountName,
        },
      };
    } else {
      // Simulate various failure scenarios for testing
      const failureReasons = [
        'Insufficient funds',
        'Invalid account number',
        'Bank service unavailable',
        'Account verification failed',
        'Transaction timeout',
      ];
      const randomReason = failureReasons[Math.floor(Math.random() * failureReasons.length)];

      logger.warn(`Mock payment failed for beneficiary ${beneficiaryId}: ${randomReason}`);

      return {
        success: false,
        transactionReference: null,
        externalTransactionId: null,
        status: 'failed',
        error: randomReason,
        message: `Payment failed: ${randomReason}`,
        metadata: {
          gateway: 'mock',
          failedAt: new Date().toISOString(),
          accountNo,
          bankName,
        },
      };
    }
  } catch (error) {
    logger.error(`Mock payment gateway error for beneficiary ${beneficiaryId}:`, error);
    throw error;
  }
};

/**
 * Verify payment status (for reconciliation)
 * @param {string} transactionReference - Transaction reference
 * @returns {Promise<Object>} Payment status
 */
const verifyPayment = async (transactionReference) => {
  // Mock verification - in real implementation, call gateway API
  await new Promise(resolve => setTimeout(resolve, 500));

  return {
    success: true,
    transactionReference,
    status: 'success',
    verifiedAt: new Date().toISOString(),
  };
};

module.exports = {
  processPayment,
  verifyPayment,
};

