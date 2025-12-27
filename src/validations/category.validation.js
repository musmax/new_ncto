const Joi = require('joi');

const fetchAllCategories = {
  query: Joi.object().keys({
    name: Joi.string(),
    type: Joi.string().valid('product'),
    page: Joi.number().min(1),
    paginate: Joi.number().min(1),
    sortBy: Joi.string().valid('createdAt', 'updatedAt', 'name', 'type').default('createdAt'),
    sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
  }),
};

const fetchCategoryById = {
  params: Joi.object().keys({
    categoryId: Joi.number().required(),
  }),
};

const createCategory = {
  body: Joi.object().keys({
    name: Joi.string().required(),
    url: Joi.string(),
    type: Joi.string().valid('product').required(),
    description: Joi.string(),
  }),
};

const updateCategoryById = {
  params: Joi.object().keys({
    categoryId: Joi.number().required(),
  }),
  body: Joi.object().keys({
    name: Joi.string(),
    url: Joi.string(),
    type: Joi.string().valid('product'),
    description: Joi.string(),
  }),
};

const deleteCategoryById = {
  params: Joi.object().keys({
    categoryId: Joi.number().required(),
  }),
};

module.exports = {
  fetchAllCategories,
  fetchCategoryById,
  createCategory,
  updateCategoryById,
  deleteCategoryById,
};
