const httpStatus = require('http-status');
const ApiError = require('../utils/ApiError');
const catchAsync = require('../utils/catchAsync');
const { departmentService } = require('../services');
const pick = require('../utils/pick');

const fetchAllDepartments = catchAsync(async (req, res) => {
  const filter = pick(req.query, ['name', 'createdAt', 'updatedAt', 'organizationId']);
  const options = pick(req.query, ['page', 'paginate', 'sortBy', 'sortOrder']);
  const departments = await departmentService.fetchAllDepartments(filter, options);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Departments fetched successfully',
    data: departments,
  });
});

const fetchDepartmentById = catchAsync(async (req, res) => {
  const department = await departmentService.fetchDepartmentById(req.params.departmentId);
  if (!department) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Department not found');
  }
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Department fetched successfully',
    data: department,
  });
});

const createDepartment = catchAsync(async (req, res) => {
  const department = await departmentService.createDepartment(req.body);
  res.status(httpStatus.CREATED).send({
    success: true,
    message: 'Department created successfully',
    data: department,
  });
});

const updateDepartmentById = catchAsync(async (req, res) => {
  await departmentService.updateDepartmentById(req.params.departmentId, req.body);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Department updated successfully',
  });
});

const deleteDepartmentById = catchAsync(async (req, res) => {
  await departmentService.deleteDepartmentById(req.params.departmentId);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Department deleted successfully',
  });
});

module.exports = {
  fetchAllDepartments,
  fetchDepartmentById,
  createDepartment,
  updateDepartmentById,
  deleteDepartmentById,
};

