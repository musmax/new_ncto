const httpStatus = require('http-status');
const { State } = require('../models/state.model');
const ApiError = require('../utils/ApiError');
const { buildWhereCondition } = require('../utils/FilterSort');
const { City } = require('../models/city.model');

/**
 * Fetch all City
 * @param {Object} filter
 * @param {string} filter.name
 * @returns {Promise<*>}
 */
const fetchAllCity = async (filter, options) => {
  const { docs, pages, total } = await City.paginate({
    where: buildWhereCondition({ ...filter }),
    ...options,
    sort: [['createdAt', 'DESC']],
  });
  return {
    Cities: docs,
    pagination: {
      limit: options.paginate,
      page: options.page,
      totalResults: total,
      totalPages: pages,
    },
  };
};

/**
 * Fetch a City by id
 * @param {number} id
 * @returns {Promise<*>}
 */
const fetchCityById = async (id) => {
  const result = City.findByPk(id, {
    include: [
      {
        association: 'state_cities',
      },
    ],
  });
  if (!result) {
    throw new ApiError(httpStatus.NOT_FOUND, 'City not found');
  }
  return result;
};

/**
 * Create City
 * @param {Object} CityBody
 * @returns {Promise<*>}
 */
const createCity = async (CityBody) => {
  const { stateId, cityObjects } = CityBody;
  // Check if the state exists
  const stateExist = await State.findByPk(stateId);
  if (!stateExist) {
    throw new ApiError(httpStatus.NOT_FOUND, 'state not found');
  }
  // Map CityObjects to include stateId for each City
  const CitysToCreate = cityObjects.map((city) => ({ ...city, stateId }));
  // Use bulkCreate to create Citys in bulk
  const createdCitys = await City.bulkCreate(CitysToCreate);
  return createdCitys;
};

/**
 * Update City by id
 * @param {number} CityId
 * @param {Object} updateBody
 * @returns {Promise<*>}
 */
const updateCityById = async (id, updateBody) => {
  const city = await fetchCityById(id);
  Object.assign(city, updateBody);
  await city.save();
  return city;
};

/**
 * Delete City by id
 * @param {number} id
 * @returns {Promise<*>}
 */
const deleteCityById = async (id) => {
  const city = await fetchCityById(id);
  await city.destroy();
  return city;
};

module.exports = {
  fetchAllCity,
  fetchCityById,
  createCity,
  updateCityById,
  deleteCityById,
};
