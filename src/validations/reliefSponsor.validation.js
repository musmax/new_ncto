const Joi = require('joi');

const fetchAllSponsors = {
  query: Joi.object().keys({
    title: Joi.string(),
    page: Joi.number().min(1),
    paginate: Joi.number().min(1),
    sortBy: Joi.string().valid('createdAt', 'updatedAt', 'title').default('createdAt'),
    sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
  }),
};

const fetchSponsorById = {
  params: Joi.object().keys({
    sponsorId: Joi.number().required(),
  }),
};

const createSponsor = {
  body: Joi.object().keys({
    title: Joi.string().required(),
    description: Joi.string(),
    logo: Joi.string(),
  }),
};

const updateSponsorById = {
  params: Joi.object().keys({
    sponsorId: Joi.number().required(),
  }),
  body: Joi.object().keys({
    title: Joi.string(),
    description: Joi.string(),
    logo: Joi.string(),
  }).min(1),
};

const deleteSponsorById = {
  params: Joi.object().keys({
    sponsorId: Joi.number().required(),
  }),
};

module.exports = {
  fetchAllSponsors,
  fetchSponsorById,
  createSponsor,
  updateSponsorById,
  deleteSponsorById,
};


