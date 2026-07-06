const Joi = require('joi');

const createPaymentScheduler = {
  params: Joi.object().keys({
    reliefId: Joi.number().integer().required(),
  }),
  body: Joi.object().keys({
    title: Joi.string().required(),
    description: Joi.string().allow(null, '').optional(),
    payment_cycle: Joi.string().required(),
    beneficiaries: Joi.array().items(Joi.number().integer()).min(1).required(),
  }),
};

module.exports = {
  createPaymentScheduler,
};

