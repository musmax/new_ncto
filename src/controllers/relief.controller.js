const httpStatus = require('http-status');
const ApiError = require('../utils/ApiError');
const catchAsync = require('../utils/catchAsync');
const { reliefService } = require('../services');
const pick = require('../utils/pick');

const fetchAllReliefs = catchAsync(async (req, res) => {
  const filter = pick(req.query, ['title', 'status', 'paymentMethod', 'createdAt', 'updatedAt']);
  const options = pick(req.query, ['page', 'paginate', 'sortBy', 'sortOrder']);
  const reliefs = await reliefService.fetchAllReliefs(filter, options);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Reliefs fetched successfully',
    data: reliefs,
  });
});

const fetchReliefById = catchAsync(async (req, res) => {
  const relief = await reliefService.fetchReliefById(req.params.reliefId);
  if (!relief) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Relief not found');
  }
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Relief fetched successfully',
    data: relief,
  });
});

const createRelief = catchAsync(async (req, res) => {
  const relief = await reliefService.createRelief(req.body, req.user.id);
  res.status(httpStatus.CREATED).send({
    success: true,
    message: 'Relief created successfully',
    data: relief,
  });
});

const updateReliefById = catchAsync(async (req, res) => {
  await reliefService.updateReliefById(req.params.reliefId, req.body);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Relief updated successfully',
  });
});

const deleteReliefById = catchAsync(async (req, res) => {
  await reliefService.deleteReliefById(req.params.reliefId);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Relief deleted successfully',
  });
});

module.exports = {
  fetchAllReliefs,
  fetchReliefById,
  createRelief,
  updateReliefById,
  deleteReliefById,
};


