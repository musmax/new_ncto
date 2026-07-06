const Joi = require('joi');

const fetchAllModules = {
  query: Joi.object().keys({
    name: Joi.string(),
    page: Joi.number().min(1),
    paginate: Joi.number().min(1),
    sortBy: Joi.string().valid('createdAt', 'updatedAt', 'name').default('createdAt'),
    sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
  }),
};

const fetchModuleById = {
  params: Joi.object().keys({
    moduleId: Joi.number().required(),
  }),
};

const createModule = {
  body: Joi.object().keys({
    name: Joi.string().required(),
    description: Joi.string(),
    url: Joi.string().uri(),
  }),
};

const updateModuleById = {
  params: Joi.object().keys({
    moduleId: Joi.number().required(),
  }),
  body: Joi.object().keys({
    name: Joi.string(),
    description: Joi.string(),
    url: Joi.string().uri(),
  }).min(1),
};

const deleteModuleById = {
  params: Joi.object().keys({
    moduleId: Joi.number().required(),
  }),
};

module.exports = {
  fetchAllModules,
  fetchModuleById,
  createModule,
  updateModuleById,
  deleteModuleById,
};

