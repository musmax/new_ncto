const httpStatus = require('http-status');
const { Review } = require('../models/review.model');
const ApiError = require('../utils/ApiError');
const { buildWhereCondition } = require('../utils/FilterSort');

/**
 * Fetch all reviews
 */
const fetchAllReviews = async (filter, options) => {
  const { docs, pages, total } = await Review.paginate({
    where: buildWhereCondition({ ...filter }),
    ...options,
    order: [[options.sortBy, options.sortOrder]],
  });
  return {
    reviews: docs,
    pagination: {
      limit: options.paginate,
      page: options.page,
      totalResults: total,
      totalPages: pages,
    },
  };
};

/**
 * Fetch review by id
 */
const fetchReviewById = async (id) => {
  return Review.findByPk(id);
};

/**
 * Create review
 */
const createReview = async (reviewBody) => {
  return Review.create({ ...reviewBody });
};

/**
 * Update review by id
 */
const updateReviewById = async (reviewId, updateBody) => {
  const review = await fetchReviewById(reviewId);
  if (!review) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Review not found');
  }
  Object.assign(review, updateBody);
  await review.save();
  return review;
};

/**
 * Delete review by id
 */
const deleteReviewById = async (reviewId) => {
  const review = await fetchReviewById(reviewId);
  if (!review) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Review not found');
  }
  await review.destroy();
  return review;
};

module.exports = {
  fetchAllReviews,
  fetchReviewById,
  createReview,
  updateReviewById,
  deleteReviewById,
};


