const httpStatus = require('http-status');
const ApiError = require('../utils/ApiError');
const catchAsync = require('../utils/catchAsync');
const { categoryService } = require('../services');
const pick = require('../utils/pick');

const fetchAllCategories = catchAsync(async (req, res) => {
  const filter = pick(req.query, ['name', 'type', 'createdAt', 'updatedAt']);
  const options = pick(req.query, ['page', 'paginate', 'sortBy', 'sortOrder']);
  const categories = await categoryService.fetchAllCategories(filter, options);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Categories fetched successfully',
    data: categories,
  });
});

const fetchCategoryById = catchAsync(async (req, res) => {
  const category = await categoryService.fetchCategoryById(req.params.categoryId);
  if (!category) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Category not found');
  }
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Category fetched successfully',
    data: category,
  });
});

const createCategory = catchAsync(async (req, res) => {
  const category = await categoryService.createCategory(req.body, req.user.id);
  res.status(httpStatus.CREATED).send({
    success: true,
    message: 'Category created successfully',
    data: category,
  });
});

const updateCategoryById = catchAsync(async (req, res) => {
  await categoryService.updateCategoryById(req.params.categoryId, req.body);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Category updated successfully',
  });
});

const deleteCategoryById = catchAsync(async (req, res) => {
  await categoryService.deleteCategoryById(req.params.categoryId);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Category deleted successfully',
  });
});

module.exports = {
  fetchAllCategories,
  fetchCategoryById,
  createCategory,
  updateCategoryById,
  deleteCategoryById,
};
