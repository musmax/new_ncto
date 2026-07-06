const httpStatus = require('http-status');
const { Department } = require('../models/department.model');
const ApiError = require('../utils/ApiError');
const { buildWhereCondition } = require('../utils/FilterSort');

/**
 * Fetch all departments
 */
const fetchAllDepartments = async (filter, options) => {
  const { docs, pages, total } = await Department.paginate({
    where: buildWhereCondition({ ...filter }),
    ...options,
    order: [[options.sortBy, options.sortOrder]],
  });
  return {
    departments: docs,
    pagination: {
      limit: options.paginate,
      page: options.page,
      totalResults: total,
      totalPages: pages,
    },
  };
};

/**
 * Helper to ensure unique department name
 */
const checkDepartmentByName = async (name) => {
  const department = await Department.findOne({
    where: { name },
  });
  if (department) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Department already exists');
  }
};

/**
 * Fetch a department by id
 */
const fetchDepartmentById = async (id) => {
  return Department.findByPk(id);
};

/**
 * Create department
 */
const createDepartment = async (departmentBody) => {
  await checkDepartmentByName(departmentBody.name);
  return Department.create({ ...departmentBody });
};

/**
 * Update department by id
 */
const updateDepartmentById = async (departmentId, updateBody) => {
  const department = await fetchDepartmentById(departmentId);
  if (!department) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Department not found');
  }
  if (updateBody.name && updateBody.name !== department.name) {
    await checkDepartmentByName(updateBody.name);
  }
  Object.assign(department, updateBody);
  await department.save();
  return department;
};

/**
 * Delete department by id
 */
const deleteDepartmentById = async (departmentId) => {
  const department = await fetchDepartmentById(departmentId);
  if (!department) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Department not found');
  }
  await department.destroy();
  return department;
};

module.exports = {
  fetchAllDepartments,
  fetchDepartmentById,
  createDepartment,
  updateDepartmentById,
  deleteDepartmentById,
};

