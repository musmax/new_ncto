const httpStatus = require('http-status');
const catchAsync = require('../utils/catchAsync');
const { reliefMemberService, roleService } = require('../services');

const addMemberToRelief = catchAsync(async (req, res) => {
    const { reliefId } = req.params;
    const { userId, roleId } = req.body;
    const member = await reliefMemberService.addMemberToRelief(reliefId, userId, roleId);
    res.status(httpStatus.CREATED).send(member);
});

const getReliefMembers = catchAsync(async (req, res) => {
    const { reliefId } = req.params;
    const members = await reliefMemberService.getReliefMembers(reliefId);
    res.status(httpStatus.OK).send(members);
});

const updateMemberRole = catchAsync(async (req, res) => {
    const { reliefId, userId } = req.params;
    const { roleId } = req.body;
    const member = await reliefMemberService.updateMemberRole(reliefId, userId, roleId);
    res.status(httpStatus.OK).send(member);
});

const removeMemberFromRelief = catchAsync(async (req, res) => {
    const { reliefId, userId } = req.params;
    await reliefMemberService.removeMemberFromRelief(reliefId, userId);
    res.status(httpStatus.NO_CONTENT).send();
});

const getReliefRoles = catchAsync(async (req, res) => {
    const roles = await roleService.getAllRoles({ type: 'relief' });
    res.status(httpStatus.OK).send(roles);
});

module.exports = {
    addMemberToRelief,
    getReliefMembers,
    updateMemberRole,
    removeMemberFromRelief,
    getReliefRoles,
};
