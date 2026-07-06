const Joi = require('joi');

const fetchAllDepartments = {
  query: Joi.object().keys({
    name: Joi.string(),
    page: Joi.number().min(1),
    paginate: Joi.number().min(1),
    sortBy: Joi.string().valid('createdAt', 'updatedAt', 'name').default('createdAt'),
    sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
    organizationId: Joi.number().required(),
  }),
};

const fetchDepartmentById = {
  params: Joi.object().keys({
    departmentId: Joi.number().required(),
  }),
};

const createDepartment = {
  body: Joi.object().keys({
    name: Joi.string().required(),
    description: Joi.string(),
    url: Joi.string().uri(),
  }),
};

const updateDepartmentById = {
  params: Joi.object().keys({
    departmentId: Joi.number().required(),
  }),
  body: Joi.object().keys({
    name: Joi.string(),
    description: Joi.string(),
    url: Joi.string().uri(),
  }).min(1),
};

const deleteDepartmentById = {
  params: Joi.object().keys({
    departmentId: Joi.number().required(),
  }),
};

module.exports = {
  fetchAllDepartments,
  fetchDepartmentById,
  createDepartment,
  updateDepartmentById,
  deleteDepartmentById,
};

