const httpStatus = require('http-status');
const ApiError = require('../utils/ApiError');
const catchAsync = require('../utils/catchAsync');
const { organisationService } = require('../services');
const pick = require('../utils/pick');

const fetchAllOrganisations = catchAsync(async (req, res) => {
  const filter = pick(req.query, [
    'name',
    'industry',
    'size',
    'isActive',
    'hasPendingReliefAwaitingNctoApproval',
    'createdAt',
    'updatedAt',
  ]);
  const options = pick(req.query, ['page', 'paginate', 'sortBy', 'sortOrder']);
  const organisations = await organisationService.fetchAllOrganisations(filter, options);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Organisations fetched successfully',
    data: organisations, 
  });
});

const fetchOrganisationById = catchAsync(async (req, res) => {
  const organisation = await organisationService.fetchOrganisationById(req.params.organisationId);
  if (!organisation) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Organisation not found');
  }
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Organisation fetched successfully',
    data: organisation,
  });
});

const createOrganisation = catchAsync(async (req, res) => {
  const organisation = await organisationService.createOrganisation(req.body);
  res.status(httpStatus.CREATED).send({
    success: true,
    message: 'Organisation created successfully',
    data: organisation,
  });
});

const updateOrganisationById = catchAsync(async (req, res) => {
  const organisation = await organisationService.updateOrganisationById(req.params.organisationId, req.body);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Organisation updated successfully',
    data: organisation,
  });
});

const deleteOrganisationById = catchAsync(async (req, res) => {
  await organisationService.deleteOrganisationById(req.params.organisationId);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Organisation deleted successfully',
  });
});

const addUserToOrganisation = catchAsync(async (req, res) => {
  const organisation = await organisationService.addUserToOrganisation(req.params.organisationId, req.body);
  res.status(httpStatus.CREATED).send({
    success: true,
    message: 'Users added to organisation successfully',
    data: organisation,
  });
});

const removeUserFromOrganisation = catchAsync(async (req, res) => {
  const organisation = await organisationService.removeUserFromOrganisation(req.body);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Users removed from organisation successfully',
    data: organisation,
  });
});

const changeUserRole = catchAsync(async (req, res) => {
  const user = await organisationService.changeUserRole(
    req.params.organisationId,
    req.body.userId,
    req.body.roleId
  );
  res.status(httpStatus.OK).send({
    success: true,
    message: 'User role changed successfully',
    data: user,
  });
});

module.exports = {
  fetchAllOrganisations,
  fetchOrganisationById,
  createOrganisation,
  updateOrganisationById,
  deleteOrganisationById,
  addUserToOrganisation,
  removeUserFromOrganisation,
  changeUserRole,
};
