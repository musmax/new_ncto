const httpStatus = require('http-status');
const ApiError = require('../utils/ApiError');
const catchAsync = require('../utils/catchAsync');
const { moduleService } = require('../services');
const pick = require('../utils/pick');

const fetchAllModules = catchAsync(async (req, res) => {
  const filter = pick(req.query, ['name', 'createdAt', 'updatedAt']);
  const options = pick(req.query, ['page', 'paginate', 'sortBy', 'sortOrder']);
  const modules = await moduleService.fetchAllModules(filter, options);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Modules fetched successfully',
    data: modules,
  });
});

const fetchModuleById = catchAsync(async (req, res) => {
  const module = await moduleService.fetchModuleById(req.params.moduleId);
  if (!module) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Module not found');
  }
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Module fetched successfully',
    data: module,
  });
});

const createModule = catchAsync(async (req, res) => {
  const module = await moduleService.createModule(req.body);
  res.status(httpStatus.CREATED).send({
    success: true,
    message: 'Module created successfully',
    data: module,
  });
});

const updateModuleById = catchAsync(async (req, res) => {
  await moduleService.updateModuleById(req.params.moduleId, req.body);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Module updated successfully',
  });
});

const deleteModuleById = catchAsync(async (req, res) => {
  await moduleService.deleteModuleById(req.params.moduleId);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Module deleted successfully',
  });
});

module.exports = {
  fetchAllModules,
  fetchModuleById,
  createModule,
  updateModuleById,
  deleteModuleById,
};

