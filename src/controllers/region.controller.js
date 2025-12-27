const httpStatus = require('http-status');
const ApiError = require('../utils/ApiError');
const catchAsync = require('../utils/catchAsync');
const { regionService } = require('../services');
const pick = require('../utils/pick');

const fetchAllRegions = catchAsync(async (req, res) => {
  const filter = pick(req.query, ['title', 'acronym']);
  const regions = await regionService.fetchAllRegions(filter);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Regions fetched successfully',
    data: regions,
  });
});

const fetchRegionById = catchAsync(async (req, res) => {
  const region = await regionService.fetchRegionById(req.params.regionId);
  if (!region) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Region not found');
  }
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Region fetched successfully',
    data: region,
  });
});

module.exports = {
  fetchAllRegions,
  fetchRegionById,
};


