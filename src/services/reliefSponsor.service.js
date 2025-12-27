const httpStatus = require('http-status');
const { ReliefSponsor } = require('../models/reliefSponsor.model');
const ApiError = require('../utils/ApiError');
const { buildWhereCondition } = require('../utils/FilterSort');

/**
 * Fetch all sponsors
 */
const fetchAllSponsors = async (filter, options) => {
  const { docs, pages, total } = await ReliefSponsor.paginate({
    where: buildWhereCondition({ ...filter }),
    ...options,
    order: [[options.sortBy, options.sortOrder]],
  });
  return {
    sponsors: docs,
    pagination: {
      limit: options.paginate,
      page: options.page,
      totalResults: total,
      totalPages: pages,
    },
  };
};

/**
 * Helper to ensure unique sponsor title
 */
const checkSponsorByTitle = async (title) => {
  const sponsor = await ReliefSponsor.findOne({
    where: { title },
  });
  if (sponsor) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Sponsor already exists');
  }
};

/**
 * Fetch a sponsor by id
 */
const fetchSponsorById = async (id) => {
  return ReliefSponsor.findByPk(id);
};

/**
 * Create sponsor
 */
const createSponsor = async (sponsorBody) => {
  await checkSponsorByTitle(sponsorBody.title);
  return ReliefSponsor.create({ ...sponsorBody });
};

/**
 * Update sponsor by id
 */
const updateSponsorById = async (sponsorId, updateBody) => {
  const sponsor = await fetchSponsorById(sponsorId);
  if (!sponsor) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Sponsor not found');
  }
  if (updateBody.title && updateBody.title !== sponsor.title) {
    await checkSponsorByTitle(updateBody.title);
  }
  Object.assign(sponsor, updateBody);
  await sponsor.save();
  return sponsor;
};

/**
 * Delete sponsor by id
 */
const deleteSponsorById = async (sponsorId) => {
  const sponsor = await fetchSponsorById(sponsorId);
  if (!sponsor) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Sponsor not found');
  }
  await sponsor.destroy();
  return sponsor;
};

module.exports = {
  fetchAllSponsors,
  fetchSponsorById,
  createSponsor,
  updateSponsorById,
  deleteSponsorById,
};


