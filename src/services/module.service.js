const httpStatus = require('http-status');
const { Module } = require('../models/module.model');
const ApiError = require('../utils/ApiError');
const { buildWhereCondition } = require('../utils/FilterSort');

/**
 * Fetch all modules
 */
const fetchAllModules = async (filter, options) => {
  const { docs, pages, total } = await Module.paginate({
    where: buildWhereCondition({ ...filter }),
    ...options,
    order: [[options.sortBy, options.sortOrder]],
  });
  return {
    modules: docs,
    pagination: {
      limit: options.paginate,
      page: options.page,
      totalResults: total,
      totalPages: pages,
    },
  };
};

/**
 * Helper to ensure unique module name
 */
const checkModuleByName = async (name) => {
  const module = await Module.findOne({
    where: { name },
  });
  if (module) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Module already exists');
  }
};

/**
 * Fetch a module by id
 */
const fetchModuleById = async (id) => {
  return Module.findByPk(id);
};

/**
 * Create module
 */
const createModule = async (moduleBody) => {
  await checkModuleByName(moduleBody.name);
  return Module.create({ ...moduleBody });
};

/**
 * Update module by id
 */
const updateModuleById = async (moduleId, updateBody) => {
  const module = await fetchModuleById(moduleId);
  if (!module) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Module not found');
  }
  if (updateBody.name && updateBody.name !== module.name) {
    await checkModuleByName(updateBody.name);
  }
  Object.assign(module, updateBody);
  await module.save();
  return module;
};

/**
 * Delete module by id
 */
const deleteModuleById = async (moduleId) => {
  const module = await fetchModuleById(moduleId);
  if (!module) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Module not found');
  }
  await module.destroy();
  return module;
};

module.exports = {
  fetchAllModules,
  fetchModuleById,
  createModule,
  updateModuleById,
  deleteModuleById,
};

