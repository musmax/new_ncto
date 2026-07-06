const httpStatus = require('http-status');
const ApiError = require('../utils/ApiError');
const catchAsync = require('../utils/catchAsync');
const { roleService } = require('../services');

const createRole = catchAsync(async (req, res) => {
  const roleData = { ...req.body };

  // If user is not admin, force organizationId to their own
  if (req.user.userType !== 'admin') {
    roleData.organizationId = req.user.organizationId;
  }

  const role = await roleService.createRole(roleData);
  res.status(httpStatus.CREATED).send(role);
});

const getRoles = catchAsync(async (req, res) => {
  const filter = { ...req.query };

  // If user is not admin, automatically filter by their organizationId
  if (req.user.userType !== 'admin') {
    filter.organizationId = req.user.organizationId;
  }

  const roles = await roleService.getAllRoles(filter);
  res.status(httpStatus.OK).send({ results: roles });
});

const getRoleById = catchAsync(async (req, res) => {
  const role = await roleService.getRolesById(req.params.roleId);
  if (!role) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Role not found');
  }

  // Security check: non-admins can only see global roles or roles from their own org
  if (req.user.userType !== 'admin' && role.organizationId !== null && role.organizationId !== req.user.organizationId) {
    throw new ApiError(httpStatus.FORBIDDEN, 'Forbidden');
  }

  res.status(httpStatus.OK).send(role);
});

const updateRoleById = catchAsync(async (req, res) => {
  const role = await roleService.getRolesById(req.params.roleId);
  if (!role) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Role not found');
  }

  // Security check: non-admins can only update roles from their own org
  if (req.user.userType !== 'admin' && role.organizationId !== req.user.organizationId) {
    throw new ApiError(httpStatus.FORBIDDEN, 'Forbidden');
  }

  const updatedRole = await roleService.updateRolesById(req.params.roleId, req.body);
  res.status(httpStatus.OK).send(updatedRole);
});

const deleteRoleById = catchAsync(async (req, res) => {
  const role = await roleService.getRolesById(req.params.roleId);
  if (!role) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Role not found');
  }

  // Security check: non-admins can only delete roles from their own org
  if (req.user.userType !== 'admin' && role.organizationId !== req.user.organizationId) {
    throw new ApiError(httpStatus.FORBIDDEN, 'Forbidden');
  }

  await roleService.deleteRolesById(req.params.roleId);
  res.status(httpStatus.NO_CONTENT).send();
});

module.exports = {
  createRole,
  getRoles,
  getRoleById,
  updateRoleById,
  deleteRoleById,
};
