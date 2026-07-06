const { ReliefMember, ReliefRole, User, Permission, Relief } = require('../models');
const ApiError = require('../utils/ApiError');
const emailService = require('./email.service');
const notificationService = require('./notification.service');
const logger = require('../config/logger');

/**
 * Add a member to a relief with a specific role
 * @param {Number} reliefId
 * @param {Number} userId
 * @param {Number} reliefRoleId
 * @returns {Promise<ReliefMember>}
 */
const addMemberToRelief = async (reliefId, userId, reliefRoleId) => {
    // Check if user is already a member
    const existingMember = await ReliefMember.findOne({
        where: { reliefId, userId },
    });
    if (existingMember) {
        throw new ApiError(httpStatus.BAD_REQUEST, 'User is already a member of this intervention');
    }

    // Check if role exists and validation
    const role = await ReliefRole.findByPk(reliefRoleId);
    if (!role) {
        throw new ApiError(httpStatus.NOT_FOUND, 'Role not found');
    }

    // Allow if Global Role (reliefId is null) OR matches specific reliefId
    if (role.reliefId !== null && role.reliefId !== parseInt(reliefId, 10)) {
        throw new ApiError(httpStatus.BAD_REQUEST, 'Role does not belong to this intervention');
    }

    const member = await ReliefMember.create({
        reliefId,
        userId,
        reliefRoleId,
    });

    // Notify user about being added to relief (Background)
    try {
        const [user, relief] = await Promise.all([
            User.findByPk(userId),
            Relief.findByPk(reliefId),
        ]);

        if (user && relief) {
            const notificationContent = `You have been added to the relief intervention "${relief.title}" as a ${role.name}.`;
            const notificationUrl = `/reliefs/${reliefId}`;
            const metadata = { reliefId: parseInt(reliefId, 10) };
            await notificationService.sendNotification(user.id, notificationContent, notificationUrl, metadata);
            await emailService.sendTemplatedEmail(user.email, 'Relief_Member_Added', {
                firstName: user.firstName,
                reliefTitle: relief.title,
                roleName: role.name,
            });
        }
    } catch (notifError) {
        logger.error(`Failed to send member added notification: ${notifError.message}`);
    }

    return member;
};

/**
 * Get all members of a specific relief
 * @param {Number} reliefId
 * @returns {Promise<ReliefMember[]>}
 */
const getReliefMembers = async (reliefId) => {
    return ReliefMember.findAll({
        where: { reliefId },
        include: [
            {
                model: User,
                as: 'user',
                attributes: ['id', 'firstName', 'lastName', 'email'],
            },
            {
                model: ReliefRole,
                as: 'reliefRole',
                include: [
                    {
                        model: Permission,
                        attributes: ['id', 'name', 'value'],
                        through: { attributes: [] },
                    },
                ],
            },
        ],
    });
};

/**
 * Update a member's role in a relief
 * @param {Number} reliefId
 * @param {Number} userId
 * @param {Number} reliefRoleId
 * @returns {Promise<ReliefMember>}
 */
const updateMemberRole = async (reliefId, userId, reliefRoleId) => {
    const member = await ReliefMember.findOne({
        where: { reliefId, userId },
    });
    if (!member) {
        throw new ApiError(httpStatus.NOT_FOUND, 'Member not found in this intervention');
    }

    const role = await ReliefRole.findByPk(reliefRoleId);
    if (!role) {
        throw new ApiError(httpStatus.NOT_FOUND, 'Role not found');
    }

    // Validation
    if (role.reliefId !== null && role.reliefId !== parseInt(reliefId, 10)) {
        throw new ApiError(httpStatus.BAD_REQUEST, 'Role does not belong to this intervention');
    }

    member.reliefRoleId = reliefRoleId;
    await member.save();

    // Notify user about role update (Background)
    try {
        const [user, relief] = await Promise.all([
            User.findByPk(userId),
            Relief.findByPk(reliefId),
        ]);

        if (user && relief) {
            const notificationContent = `Your role in the relief intervention "${relief.title}" has been updated to ${role.name}.`;
            const notificationUrl = `/reliefs/${reliefId}`;
            const metadata = { reliefId: parseInt(reliefId, 10) };
            await notificationService.sendNotification(user.id, notificationContent, notificationUrl, metadata);
            await emailService.sendTemplatedEmail(user.email, 'Relief_Member_Added', {
                firstName: user.firstName,
                reliefTitle: relief.title,
                roleName: role.name,
            });
        }
    } catch (notifError) {
        logger.error(`Failed to send member role update notification: ${notifError.message}`);
    }

    return member;
};

/**
 * Remove a member from a relief
 * @param {Number} reliefId
 * @param {Number} userId
 * @returns {Promise<void>}
 */
const removeMemberFromRelief = async (reliefId, userId) => {
    const member = await ReliefMember.findOne({
        where: { reliefId, userId },
    });
    if (!member) {
        throw new ApiError(httpStatus.NOT_FOUND, 'Member not found in this intervention');
    }
    await member.destroy();
};

/**
 * Check if a user has a specific permission within a relief context
 * @param {Number} userId
 * @param {Number} reliefId
 * @param {String} permissionValue
 * @returns {Promise<Boolean>}
 */
const checkPermission = async (userId, reliefId, permissionValue) => {
    const member = await ReliefMember.findOne({
        where: { reliefId, userId },
        include: [
            {
                model: ReliefRole,
                as: 'reliefRole',
                include: [
                    {
                        model: Permission,
                        where: { value: permissionValue },
                        required: true,
                    },
                ],
            },
        ],
    });

    return !!member;
};

module.exports = {
    addMemberToRelief,
    getReliefMembers,
    updateMemberRole,
    removeMemberFromRelief,
    checkPermission,
};
