const { Currency } = require('../models');
const ApiError = require('../utils/ApiError');

/**
 * Create a new currency
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Next middleware function
 */
const createCurrency = async (req, res, next) => {
  try {
    const { code, name, symbol } = req.body;

    // Validate required fields
    if (!code || !name) {
      throw new ApiError(400, 'Code and name are required');
    }

    // Check if currency code already exists
    const existingCurrency = await Currency.findOne({ where: { code } });
    if (existingCurrency) {
      throw new ApiError(409, 'Currency code already exists');
    }

    // Create new currency in the database
    const newCurrency = await Currency.create({ code, name, symbol });

    res.status(201).send({
      success: true,
      message: 'Currency created successfully',
      data: newCurrency,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get all currencies
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Next middleware function
 */
const getAllCurrencies = async (req, res, next) => {
  try {
    const currencies = await Currency.findAll();

    res.status(200).send({
      success: true,
      message: 'Currencies retrieved successfully',
      data: currencies,
      count: currencies.length,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get currency by code
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Next middleware function
 */
const getCurrencyByCode = async (req, res, next) => {
  try {
    const { code } = req.params;

    const currency = await Currency.findOne({ where: { code } });
    if (!currency) {
      throw new ApiError(404, 'Currency not found');
    }

    res.status(200).send({
      success: true,
      message: 'Currency retrieved successfully',
      data: currency,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Update currency by code
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Next middleware function
 */
const updateCurrencyByCode = async (req, res, next) => {
  try {
    const { code } = req.params;
    const { name, symbol, isActive } = req.body;

    const currency = await Currency.findOne({ where: { code } });
    if (!currency) {
      throw new ApiError(404, 'Currency not found');
    }

    // Update the currency properties if provided
    if (name !== undefined) {
      currency.name = name;
    }
    if (symbol !== undefined) {
      currency.symbol = symbol;
    }
    if (isActive !== undefined) {
      currency.isActive = isActive;
    }

    await currency.save();

    res.status(200).send({
      success: true,
      message: 'Currency updated successfully',
      data: currency,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Delete currency by code
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Next middleware function
 */
const deleteCurrencyByCode = async (req, res, next) => {
  try {
    const { code } = req.params;

    const currency = await Currency.findOne({ where: { code } });
    if (!currency) {
      throw new ApiError(404, 'Currency not found');
    }

    await currency.destroy();

    res.status(200).send({
      success: true,
      message: 'Currency deleted successfully',
      data: currency,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createCurrency,
  getAllCurrencies,
  getCurrencyByCode,
  updateCurrencyByCode,
  deleteCurrencyByCode,
};

/**
 * Helper function to validate if a currency code exists in the database
 * @param {string} code - Currency code to validate
 * @returns {Promise<boolean>} - True if currency exists and is active
 */
const validateCurrencyExists = async (code) => {
  const currency = await Currency.findOne({
    where: {
      code,
      isActive: true,
    },
  });

  return !!currency;
};

module.exports.validateCurrencyExists = validateCurrencyExists;
