const Joi = require('joi');

const createCurrency = {
  body: Joi.object().keys({
    code: Joi.string().length(3).required().uppercase(),
    name: Joi.string().required(),
    symbol: Joi.string().optional(),
  }),
};

const updateCurrency = {
  params: Joi.object().keys({
    code: Joi.string().length(3).required().uppercase(),
  }),
  body: Joi.object().keys({
    name: Joi.string().optional(),
    symbol: Joi.string().optional(),
  }),
};

const getCurrencyByCode = {
  params: Joi.object().keys({
    code: Joi.string().length(3).required().uppercase(),
  }),
};

const deleteCurrencyByCode = {
  params: Joi.object().keys({
    code: Joi.string().length(3).required().uppercase(),
  }),
};

module.exports = {
  createCurrency,
  updateCurrency,
  getCurrencyByCode,
  deleteCurrencyByCode,
};
