const httpStatus = require('http-status');
const { Category } = require('../models/category.model');
const ApiError = require('../utils/ApiError');
const { buildWhereCondition } = require('../utils/FilterSort');

/**
 * Fetch all categories
 * @param {Object} filter
 * @param {string} filter.name
 * @returns {Promise<*>}
 */
const fetchAllCategories = async (filter, options) => {
  const { docs, pages, total } = await Category.paginate({
    where: buildWhereCondition({ ...filter, }),
    ...options,
    order: [[options.sortBy, options.sortOrder]],
  });
  return {
    categories: docs,
    pagination: {
      limit: options.paginate,
      page: options.page,
      totalResults: total,
      totalPages: pages,
    },
  };
};


/**
 * helper function to check category by name
 */
const checkCategoryByName = async (name) => {
  const category = await Category.findOne({
    where: {
      name,
    }
  })
  if (category) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Category already exist');
  }
}

/**
 * Fetch a category by id
 * @param {number} id
 * @returns {Promise<*>}
 */
const fetchCategoryById = async (id) => {
  return Category.findByPk(id);
};

/**
 * Create category
 * @param {Object} categoryBody
 * @returns {Promise<*>}
 */
const createCategory = async (categoryBody) => {
  // check if category already exist
  await checkCategoryByName(categoryBody.name);
  return Category.create({ ...categoryBody });
};

/**
 * Update category by id
 * @param {number} categoryId
 * @param {Object} updateBody
 * @param {string} updateBody.name
 * @param {number} updateBody.parentId
 * @param {string} updateBody.url
 * @returns {Promise<*>}
 */
const updateCategoryById = async (categoryId, updateBody) => {
  const category = await fetchCategoryById(categoryId);
  if (!category) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Category not found');
  }
  await checkCategoryByName(updateBody.name);
  Object.assign(category, updateBody);
  await category.save();
  return category;
};

/**
 * Delete category by id
 * @param {number} categoryId
 * @returns {Promise<*>}
 */
const deleteCategoryById = async (categoryId) => {
  const category = await fetchCategoryById(categoryId);
  if (!category) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Category not found');
  }
  await category.destroy();
  return category;
};

module.exports = {
  fetchAllCategories,
  fetchCategoryById,
  createCategory,
  updateCategoryById,
  deleteCategoryById,
};
