const Joi = require('joi');

const getRegionById = {
  params: Joi.object().keys({
    regionId: Joi.number().required(),
  }),
};

const queryRegions = {
  query: Joi.object().keys({
    title: Joi.string(),
    acronym: Joi.string(),
  }),
};

module.exports = {
  getRegionById,
  queryRegions,
};


