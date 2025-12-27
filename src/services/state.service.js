const httpStatus = require('http-status');
const { Country } = require('../models/country.model');
const { State } = require('../models/state.model');
const ApiError = require('../utils/ApiError');
const { buildWhereCondition } = require('../utils/FilterSort');

/**
 * Fetch all State
 * @param {Object} filter
 * @param {string} filter.name
 * @returns {Promise<*>}
 */
const fetchAllState = async (filter, options) => {
  const { docs, pages, total } = await State.paginate({
    where: buildWhereCondition({ ...filter }),
    ...options,
  });
  return {
    states: docs,
    pagination: {
      limit: options.paginate,
      page: options.page,
      totalResults: total,
      totalPages: pages,
    },
  };
};

/**
 * Fetch a State by id
 * @param {number} id
 * @returns {Promise<*>}
 */
const fetchStateById = async (id) => {
  const result = State.findByPk(id, {
    include: [
      {
        association: 'state_cities',
      },
      {
        association: 'country_state',
      },
    ],
  });
  if (!result) {
    throw new ApiError(httpStatus.NOT_FOUND, 'State not found');
  }
  return result;
};

/**
 * Create State
 * @param {Object} StateBody
 * @returns {Promise<*>}
 */
const createState = async (stateBody) => {
  const { countryId, stateObjects } = stateBody;

  // Check if the country exists
  const countryExist = await Country.findByPk(countryId);
  if (!countryExist) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Country not found');
  }
  // Map stateObjects to include countryId for each state
  const statesToCreate = stateObjects.map((state) => ({ ...state, countryId }));
  // Use bulkCreate to create states in bulk
  const createdStates = await State.bulkCreate(statesToCreate);
  return createdStates;
};

/**
 * Update State by id
 * @param {number} StateId
 * @param {Object} updateBody
 * @returns {Promise<*>}
 */
const updateStateById = async (id, updateBody) => {
  const state = await fetchStateById(id);
  Object.assign(state, updateBody);
  await state.save();
  return state;
};

/**
 * Delete State by id
 * @param {number} id
 * @returns {Promise<*>}
 */
const deleteStateById = async (id) => {
  const state = await fetchStateById(id);
  await state.destroy();
  return state;
};

module.exports = {
  fetchAllState,
  fetchStateById,
  createState,
  updateStateById,
  deleteStateById,
};
