const httpStatus = require('http-status');
const catchAsync = require('../utils/catchAsync');
const { reliefRoleService } = require('../services');

const getReliefRoles = catchAsync(async (req, res) => {
    const roles = await reliefRoleService.getReliefRoles(req.params.reliefId);
    res.send({ roles });
});

const createReliefRole = catchAsync(async (req, res) => {
    const role = await reliefRoleService.createReliefRole(req.params.reliefId, req.body, req.user.id);
    res.status(httpStatus.CREATED).send({ role });
});

const getReliefRole = catchAsync(async (req, res) => {
    const role = await reliefRoleService.getReliefRoleById(req.params.roleId);
    if (!role) {
        res.status(httpStatus.NOT_FOUND).send({ message: 'Role not found' });
    }
    res.send({ role });
});

const updateReliefRole = catchAsync(async (req, res) => {
    const role = await reliefRoleService.updateReliefRole(req.params.reliefId, req.params.roleId, req.body, req.user.id);
    res.send({ role });
});

const deleteReliefRole = catchAsync(async (req, res) => {
    await reliefRoleService.deleteReliefRole(req.params.reliefId, req.params.roleId, req.user.id);
    res.status(httpStatus.NO_CONTENT).send();
});

module.exports = {
    getReliefRoles,
    createReliefRole,
    getReliefRole,
    updateReliefRole,
    deleteReliefRole,
};
