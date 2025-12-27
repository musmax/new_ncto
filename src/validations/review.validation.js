const Joi = require('joi');

const fetchAllReviews = {
  query: Joi.object().keys({
    verdict: Joi.string().valid('approved', 'rejected'),
    userId: Joi.number(),
    reliefId: Joi.number(),
    page: Joi.number().min(1),
    paginate: Joi.number().min(1),
    sortBy: Joi.string().valid('createdAt', 'updatedAt', 'verdict').default('createdAt'),
    sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
  }),
};

const fetchReviewById = {
  params: Joi.object().keys({
    reviewId: Joi.number().required(),
  }),
};

const createReview = {
  body: Joi.object().keys({
    reliefId: Joi.number().required(),
    verdict: Joi.string().valid('approved', 'rejected').required(),
    reason: Joi.when('verdict', {
      is: 'rejected',
      then: Joi.string().required(),
      otherwise: Joi.string().allow(null, ''),
    }),
  }),
};

const updateReviewById = {
  params: Joi.object().keys({
    reviewId: Joi.number().required(),
  }),
  body: Joi.object().keys({
    verdict: Joi.string().valid('approved', 'rejected'),
    reason: Joi.when('verdict', {
      is: 'rejected',
      then: Joi.string().required(),
      otherwise: Joi.string().allow(null, ''),
    }),
  }).min(1),
};

const deleteReviewById = {
  params: Joi.object().keys({
    reviewId: Joi.number().required(),
  }),
};

module.exports = {
  fetchAllReviews,
  fetchReviewById,
  createReview,
  updateReviewById,
  deleteReviewById,
};


