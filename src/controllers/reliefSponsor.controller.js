const httpStatus = require('http-status');
const ApiError = require('../utils/ApiError');
const catchAsync = require('../utils/catchAsync');
const { reliefSponsorService } = require('../services');
const pick = require('../utils/pick');

const fetchAllSponsors = catchAsync(async (req, res) => {
  const filter = pick(req.query, ['title', 'createdAt', 'updatedAt']);
  const options = pick(req.query, ['page', 'paginate', 'sortBy', 'sortOrder']);
  const sponsors = await reliefSponsorService.fetchAllSponsors(filter, options);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Sponsors fetched successfully',
    data: sponsors,
  });
});

const fetchSponsorById = catchAsync(async (req, res) => {
  const sponsor = await reliefSponsorService.fetchSponsorById(req.params.sponsorId);
  if (!sponsor) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Sponsor not found');
  }
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Sponsor fetched successfully',
    data: sponsor,
  });
});

const createSponsor = catchAsync(async (req, res) => {
  const sponsor = await reliefSponsorService.createSponsor(req.body);
  res.status(httpStatus.CREATED).send({
    success: true,
    message: 'Sponsor created successfully',
    data: sponsor,
  });
});

const updateSponsorById = catchAsync(async (req, res) => {
  await reliefSponsorService.updateSponsorById(req.params.sponsorId, req.body);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Sponsor updated successfully',
  });
});

const deleteSponsorById = catchAsync(async (req, res) => {
  await reliefSponsorService.deleteSponsorById(req.params.sponsorId);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Sponsor deleted successfully',
  });
});

module.exports = {
  fetchAllSponsors,
  fetchSponsorById,
  createSponsor,
  updateSponsorById,
  deleteSponsorById,
};


