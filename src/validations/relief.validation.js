const Joi = require('joi');

const fetchAllReliefs = {
  query: Joi.object().keys({
    title: Joi.string(),
    status: Joi.string().valid('pending', 'under-review', 'approved'),
    paymentMethod: Joi.string().valid('cash', 'kind'),
    page: Joi.number().min(1),
    paginate: Joi.number().min(1),
    sortBy: Joi.string().valid('createdAt', 'updatedAt', 'title', 'status').default('createdAt'),
    sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
  }),
};

const fetchReliefById = {
  params: Joi.object().keys({
    reliefId: Joi.number().required(),
  }),
};

const createRelief = {
  body: Joi.object().keys({
    title: Joi.string().required(),
    description: Joi.string().required(),
    status: Joi.string().valid('pending', 'under-review', 'approved').default('pending'),
    amount: Joi.number().required(),
    paymentMethod: Joi.string().valid('cash', 'kind').required(),
    paymentMechanism: Joi.string().required(),
    currency: Joi.string().required().default('NGN'),
    amountPerBenefactor: Joi.number().required(),
    paymentCycle: Joi.string().valid('monthly', 'weekly', 'quarterly').required(),
    paymentType: Joi.string().valid('recurrent', 'one-time').required(),
    startDate: Joi.date().iso().required(),
    endDate: Joi.date().iso().min(Joi.ref('startDate')).required(),
    reviewerId: Joi.number().required(),
    sponsors: Joi.array().items(
      Joi.object().keys({
        sponsorId: Joi.number().required(),
        contributionAmount: Joi.number().min(0),
      })
    ).min(1),
    beneficaryLocationMetrics: Joi.object().keys({
      regions: Joi.array().items(Joi.string()).required(),
      stateIndicator: Joi.string().valid('origin', 'residence').required(),
      states: Joi.array()
        .items(Joi.object().keys({
          state: Joi.string().required(),
          cities: Joi.array().items(Joi.string()).required(),
        }))
        .required(),
    }),
    reliefQuotas: Joi.array().items(
      Joi.object().keys({
        stateId: Joi.number().required(),
        quota: Joi.number().required(),
      })
    ).optional(),
  }),
  beneficaryIds: Joi.array().items(Joi.number()),
  disbursement_conditions: Joi.array().items(Joi.object().keys({
    condition: Joi.string().required(),
    value: Joi.number().required(),
  })),
};

const updateReliefById = {
  params: Joi.object().keys({
    reliefId: Joi.number().required(),
  }),
  body: Joi.object().keys({
    title: Joi.string(),
    description: Joi.string(),
    status: Joi.string().valid('pending', 'under-review', 'approved'),
    amount: Joi.number(),
    paymentMethod: Joi.string().valid('cash', 'kind'),
    paymentMechanism: Joi.string(),
    currency: Joi.string().default('NGN'),
    amountPerBenefactor: Joi.number(),
    paymentCycle: Joi.string().valid('monthly', 'weekly', 'quarterly'),
    paymentType: Joi.string().valid('recurrent', 'one-time'),
    startDate: Joi.date().iso(),
    endDate: Joi.date().iso().min(Joi.ref('startDate')),
    reviewerId: Joi.number(),
    stateIndicator: Joi.string().valid('origin', 'residence'),
    sponsors: Joi.array().items(
      Joi.object().keys({
        sponsorId: Joi.number().required(),
        contributionAmount: Joi.number().min(0),
      })
    ),
    regionIds: Joi.array().items(Joi.number()),
    countryIds: Joi.array().items(Joi.number()),
    reliefQuotas: Joi.array().items(
      Joi.object().keys({
        stateId: Joi.number().required(),
        quota: Joi.number().required(),
      })
    ),
    beneficaryLocationMetrics: Joi.object().keys({
      regions: Joi.array().items(Joi.string()),
      stateIndicator: Joi.string().valid('origin', 'residence'),
      states: Joi.array()
        .items(Joi.object().keys({
          state: Joi.string().required(),
          cities: Joi.array().items(Joi.string()).required(),
        }))
    }),
    beneficaryIds: Joi.array().items(Joi.number()),
  }).min(1),
};

const deleteReliefById = {
  params: Joi.object().keys({
    reliefId: Joi.number().required(),
  }),
};

module.exports = {
  fetchAllReliefs,
  fetchReliefById,
  createRelief,
  updateReliefById,
  deleteReliefById,
};
