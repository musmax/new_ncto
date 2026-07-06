const httpStatus = require('http-status');
const ApiError = require('../utils/ApiError');
const catchAsync = require('../utils/catchAsync');
const { cityService } = require('../services');
const pick = require('../utils/pick');

const fetchAllcitys = catchAsync(async (req, res) => {
  const filter = pick(req.query, ['name', 'stateName']);
  const options = pick(req.query, ['paginate', 'page']);
  const citys = await cityService.fetchAllCity(filter, options);
  res.status(httpStatus.OK).send({
    success: true,
    message: ' Cities fetched successfully',
    data: citys,
  });
});

const fetchcitysById = catchAsync(async (req, res) => {
  const citys = await cityService.fetchCityById(req.params.id);
  if (!citys) {
    throw new ApiError(httpStatus.NOT_FOUND, ' city not found');
  }
  res.status(httpStatus.OK).send({
    success: true,
    message: 'city fetched successfully',
    data: citys,
  });
});

const createcitys = catchAsync(async (req, res) => {
  const citys = await cityService.createCity(req.body);
  res.status(httpStatus.CREATED).send({
    success: true,
    message: 'city created successfully',
    data: citys,
  });
});

const updatecitysById = catchAsync(async (req, res) => {
  await cityService.updateCityById(req.params.id, req.body);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'city updated successfully',
  });
});

const deletecitysById = catchAsync(async (req, res) => {
  await cityService.deleteCityById(req.params.id);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'city deleted successfully',
  });
});

module.exports = {
  fetchAllcitys,
  fetchcitysById,
  createcitys,
  updatecitysById,
  deletecitysById,
};
