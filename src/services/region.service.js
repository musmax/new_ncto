const { Region } = require('../models/region.model');
const { buildWhereCondition } = require('../utils/FilterSort');

/**
 *  Fetch all regions
 * @param {Object} filter
 * @param {string} filter.title
 * @returns {Promise<*>}
 */
const fetchAllRegions = async (filter) => {
  return Region.findAll({
    where: buildWhereCondition(filter),
  });
};

/**
 * Fetch a region by id
 * @param id
 * @returns {Promise<*>}
 */
const fetchRegionById = async (id) => {
  return Region.findByPk(id);
};

module.exports = {
  fetchAllRegions,
  fetchRegionById,
};


