const httpStatus = require('http-status');
const ApiError = require('../utils/ApiError');
const catchAsync = require('../utils/catchAsync');
const { stateService } = require('../services');
const pick = require('../utils/pick');

const fetchAllstates = catchAsync(async (req, res) => {
  const filter = pick(req.query, ['name', 'region']);
  const options = pick(req.query, ['paginate', 'page']);
  const states = await stateService.fetchAllState(filter, options);
  res.status(httpStatus.OK).send({
    success: true,
    message: ' states fetched successfully',
    data: states,
  });
});

const fetchstatesById = catchAsync(async (req, res) => {
  const states = await stateService.fetchStateById(req.params.id);
  if (!states) {
    throw new ApiError(httpStatus.NOT_FOUND, ' states not found');
  }
  res.status(httpStatus.OK).send({
    success: true,
    message: 'states fetched successfully',
    data: states,
  });
});

const createstates = catchAsync(async (req, res) => {
  const states = await stateService.createState(req.body);
  res.status(httpStatus.CREATED).send({
    success: true,
    message: 'states created successfully',
    data: states,
  });
});

const updatestatesById = catchAsync(async (req, res) => {
  await stateService.updateStateById(req.params.id, req.body);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'states updated successfully',
  });
});

const deletestatesById = catchAsync(async (req, res) => {
  await stateService.deleteStateById(req.params.id);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'states deleted successfully',
  });
});

module.exports = {
  fetchAllstates,
  fetchstatesById,
  createstates,
  updatestatesById,
  deletestatesById,
};
