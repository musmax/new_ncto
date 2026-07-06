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
      limit: 50,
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

const createStates = [
  // South East
  { countryId: 160, name: 'Abia', region: 'South East', code: 'AB' },
  { countryId: 160, name: 'Anambra', region: 'South East', code: 'AN' },
  { countryId: 160, name: 'Ebonyi', region: 'South East', code: 'EB' },
  { countryId: 160, name: 'Enugu', region: 'South East', code: 'EN' },
  { countryId: 160, name: 'Imo', region: 'South East', code: 'IM' },

  // South South
  { countryId: 160, name: 'Akwa Ibom', region: 'South South', code: 'AK' },
  { countryId: 160, name: 'Bayelsa', region: 'South South', code: 'BY' },
  { countryId: 160, name: 'Cross River', region: 'South South', code: 'CR' },
  { countryId: 160, name: 'Delta', region: 'South South', code: 'DE' },
  { countryId: 160, name: 'Edo', region: 'South South', code: 'ED' },
  { countryId: 160, name: 'Rivers', region: 'South South', code: 'RI' },

  // South West
  { countryId: 160, name: 'Ekiti', region: 'South West', code: 'EK' },
  { countryId: 160, name: 'Lagos', region: 'South West', code: 'LA' },
  { countryId: 160, name: 'Ogun', region: 'South West', code: 'OG' },
  { countryId: 160, name: 'Ondo', region: 'South West', code: 'ON' },
  { countryId: 160, name: 'Osun', region: 'South West', code: 'OS' },
  { countryId: 160, name: 'Oyo', region: 'South West', code: 'OY' },

  // North Central
  { countryId: 160, name: 'Benue', region: 'North Central', code: 'BE' },
  { countryId: 160, name: 'Kogi', region: 'North Central', code: 'KO' },
  { countryId: 160, name: 'Kwara', region: 'North Central', code: 'KW' },
  { countryId: 160, name: 'Nasarawa', region: 'North Central', code: 'NA' },
  { countryId: 160, name: 'Niger', region: 'North Central', code: 'NI' },
  { countryId: 160, name: 'Plateau', region: 'North Central', code: 'PL' },
  { countryId: 160, name: 'FCT (Abuja)', region: 'North Central', code: 'FC' },

  // North East
  { countryId: 160, name: 'Adamawa', region: 'North East', code: 'AD' },
  { countryId: 160, name: 'Bauchi', region: 'North East', code: 'BA' },
  { countryId: 160, name: 'Borno', region: 'North East', code: 'BO' },
  { countryId: 160, name: 'Gombe', region: 'North East', code: 'GO' },
  { countryId: 160, name: 'Taraba', region: 'North East', code: 'TA' },
  { countryId: 160, name: 'Yobe', region: 'North East', code: 'YO' },

  // North West
  { countryId: 160, name: 'Jigawa', region: 'North West', code: 'JI' },
  { countryId: 160, name: 'Kaduna', region: 'North West', code: 'KD' },
  { countryId: 160, name: 'Kano', region: 'North West', code: 'KN' },
  { countryId: 160, name: 'Katsina', region: 'North West', code: 'KT' },
  { countryId: 160, name: 'Kebbi', region: 'North West', code: 'KE' },
  { countryId: 160, name: 'Sokoto', region: 'North West', code: 'SO' },
  { countryId: 160, name: 'Zamfara', region: 'North West', code: 'ZA' },
];

const seedStates = async () => {
  for (const state of createStates) {
    await State.update(
      { code: state.code },
      { where: { name: state.name } }
    );
  }
  console.log('States seeded successfully');
};

module.exports = {
  fetchAllState,
  fetchStateById,
  createState,
  updateStateById,
  deleteStateById,
  seedStates,
};



