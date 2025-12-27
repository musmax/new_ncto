const Joi = require('joi');

const fetchAllStates = {
  query: Joi.object().keys({
    countryId: Joi.string(),
    code: Joi.string(),
    name: Joi.string(),
    region: Joi.string(),
  }),
};

const fetchStateById = {
  params: Joi.object().keys({
    id: Joi.number().required(),
  }),
};

const createState = {
  body: Joi.object().keys({
    countryId: Joi.number().required(),
    stateObjects: Joi.array().items(
      Joi.object().keys({
        name: Joi.string().required(),
        code: Joi.string(),
      })
    ),
  }),
};

const updateStateById = {
  params: Joi.object().keys({
    id: Joi.number().required(),
  }),
  body: Joi.object().keys({
    countryId: Joi.number(),
    name: Joi.string(),
    code: Joi.string(),
  }),
};

const deleteStateById = {
  params: Joi.object().keys({
    id: Joi.number().required(),
  }),
};

module.exports = {
  fetchAllStates,
  fetchStateById,
  createState,
  updateStateById,
  deleteStateById,
};
