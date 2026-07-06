const objectId = (value, helpers) => {
  if (!value.match(/^[0-9a-fA-F]{24}$/)) {
    return helpers.message('"{{#label}}" must be a valid mongo id');
  }
  return value;
};

const password = (value, helpers) => {
  if (value.length < 8) {
    return helpers.message('password must be at least 8 characters');
  }
  if (!value.match(/\d/) || !value.match(/[a-zA-Z]/)) {
    return helpers.message('password must contain at least 1 letter and 1 number');
  }
  return value;
};

const currencyCode = async (value, helpers) => {
  // Import dynamically to avoid circular dependencies
  const { Currency } = require('../models');

  if (!value || typeof value !== 'string' || value.length !== 3) {
    return helpers.message('"{{#label}}" must be a valid 3-character currency code');
  }

  const currency = await Currency.findOne({
    where: {
      code: value.toUpperCase(),
      isActive: true
    }
  });

  if (!currency) {
    return helpers.message('"{{#label}}" must be a valid and active currency code');
  }

  return value.toUpperCase();
};

module.exports = {
  objectId,
  password,
  currencyCode,
};
