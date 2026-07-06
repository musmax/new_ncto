const Joi = require('joi');

const fetchAllCities = {
  query: Joi.object().keys({
    stateId: Joi.number(),
    code: Joi.string(),
    name: Joi.string(),
    stateName: Joi.string(),
    page: Joi.number().integer(),
    paginate: Joi.number().integer(),
  }),
};

const fetchCityById = {
  params: Joi.object().keys({
    id: Joi.number().required(),
  }),
};

const createCity = {
  body: Joi.object().keys({
    stateId: Joi.number().required(),
    cityObjects: Joi.array().items(
      Joi.object().keys({
        name: Joi.string().required(),
        code: Joi.string(),
      })
    ),
  }),
};

const updateCityById = {
  params: Joi.object().keys({
    id: Joi.number().required(),
  }),
  body: Joi.object().keys({
    stateId: Joi.number(),
    name: Joi.string(),
    code: Joi.string(),
  }),
};

const deleteCityById = {
  params: Joi.object().keys({
    id: Joi.number().required(),
  }),
};

module.exports = {
  fetchAllCities,
  fetchCityById,
  createCity,
  updateCityById,
  deleteCityById,
};
