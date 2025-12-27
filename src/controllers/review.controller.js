const httpStatus = require('http-status');
const ApiError = require('../utils/ApiError');
const catchAsync = require('../utils/catchAsync');
const { reviewService } = require('../services');
const pick = require('../utils/pick');

const fetchAllReviews = catchAsync(async (req, res) => {
  const filter = pick(req.query, ['verdict', 'userId', 'createdAt', 'updatedAt']);
  const options = pick(req.query, ['page', 'paginate', 'sortBy', 'sortOrder']);
  const reviews = await reviewService.fetchAllReviews(filter, options);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Reviews fetched successfully',
    data: reviews,
  });
});

const fetchReviewById = catchAsync(async (req, res) => {
  const review = await reviewService.fetchReviewById(req.params.reviewId);
  if (!review) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Review not found');
  }
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Review fetched successfully',
    data: review,
  });
});

const createReview = catchAsync(async (req, res) => {
  const review = await reviewService.createReview({
    ...req.body,
    userId: req.user.id,
  });
  res.status(httpStatus.CREATED).send({
    success: true,
    message: 'Review created successfully',
    data: review,
  });
});

const updateReviewById = catchAsync(async (req, res) => {
  await reviewService.updateReviewById(req.params.reviewId, req.body);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Review updated successfully',
  });
});

const deleteReviewById = catchAsync(async (req, res) => {
  await reviewService.deleteReviewById(req.params.reviewId);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Review deleted successfully',
  });
});

module.exports = {
  fetchAllReviews,
  fetchReviewById,
  createReview,
  updateReviewById,
  deleteReviewById,
};


