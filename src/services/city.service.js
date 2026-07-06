const { Op } = require('sequelize');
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
  const where = buildWhereCondition({ ...filter });
  const include = [
    {
      association: 'state_cities',
      attributes: ['id', 'name'],
      required: false,
    },
  ];

  if (filter.stateName) {
    let { stateName } = filter;
    delete where.stateName;

    // Normalize to array
    if (typeof stateName === 'string') {
      stateName = stateName.split(',').map((s) => s.trim());
    } else if (!Array.isArray(stateName)) {
      stateName = [stateName];
    }

    include[0].where = { name: { [Op.in]: stateName } };
    include[0].required = true;
  }

  const limit = options.paginate || 10;
  const page = options.page || 1;
  const offset = (page - 1) * limit;

  const count = await City.count({
    where,
    include,
    distinct: true,
    col: 'id',
  });

  const rows = await City.findAll({
    where,
    include,
    limit,
    offset,
    order: [['createdAt', 'DESC'], ['id', 'DESC']],
    subQuery: false,
  });

  return {
    Cities: rows,
    pagination: {
      limit: parseInt(limit, 10),
      page: parseInt(page, 10),
      totalResults: count,
      totalPages: Math.ceil(count / limit),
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
