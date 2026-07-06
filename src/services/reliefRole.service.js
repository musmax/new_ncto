const httpStatus = require('http-status');
const { Op } = require('sequelize');
const { ReliefRole, Permission, ReliefMember } = require('../models');
const ApiError = require('../utils/ApiError');

/**
 * Get roles for a specific relief (Global + Custom)
 * @param {Number} reliefId
 * @returns {Promise<ReliefRole[]>}
 */
const getReliefRoles = async (reliefId) => {
    return ReliefRole.findAll({
        where: {
            [Op.or]: [
                { reliefId: null },       // Global Default Roles
                { reliefId: reliefId },   // Custom Roles for this relief
            ],
        },
        include: [
            {
                model: Permission,
                attributes: ['id', 'name', 'value', 'description'],
                through: { attributes: [] },
            },
        ],
        order: [
            ['isSystem', 'DESC'], // System roles first
            ['name', 'ASC'],
        ],
    });
};

/**
 * Get a specific relief role by ID
 * @param {Number} roleId
 * @returns {Promise<ReliefRole>}
 */
const getReliefRoleById = async (roleId) => {
    return ReliefRole.findByPk(roleId, {
        include: [
            {
                model: Permission,
                attributes: ['id', 'name', 'value'],
                through: { attributes: [] },
            },
        ],
    });
};

/**
 * Create a custom relief role
 * @param {Number} reliefId
 * @param {Object} roleBody
 * @param {Number} userId - Creator ID
 * @returns {Promise<ReliefRole>}
 */
const createReliefRole = async (reliefId, roleBody, userId) => {
    const { name, permissions } = roleBody;

    // 1. Check duplicate name in this relief
    const duplicate = await ReliefRole.findOne({
        where: {
            reliefId,
            name,
        },
    });

    if (duplicate) {
        throw new ApiError(httpStatus.BAD_REQUEST, 'Role name already exists in this intervention');
    }

    // 2. Validate permissions
    if (permissions && permissions.length > 0) {
        const validPermissions = await Permission.count({
            where: {
                id: { [Op.in]: permissions },
                isRelief: true,
            },
        });

        if (validPermissions !== permissions.length) {
            throw new ApiError(httpStatus.BAD_REQUEST, 'One or more permissions are invalid or not applicable for relief roles');
        }
    }

    // 3. Create Role
    const role = await ReliefRole.create({
        ...roleBody,
        reliefId,
        isSystem: false,
        createdBy: userId,
    });

    // 4. Assign Permissions
    if (permissions && permissions.length > 0) {
        await role.addPermissions(permissions);
    }

    return getReliefRoleById(role.id);
};

/**
 * Update a custom relief role
 * @param {Number} reliefId
 * @param {Number} roleId
 * @param {Object} updateBody
 * @param {Number} requestingUserId
 * @returns {Promise<ReliefRole>}
 */
const updateReliefRole = async (reliefId, roleId, updateBody, requestingUserId) => {
    const role = await getReliefRoleById(roleId);

    if (!role) {
        throw new ApiError(httpStatus.NOT_FOUND, 'Role not found');
    }

    // Security Check: Ensure role belongs to this relief OR is global (but strictly block global edits)
    if (role.isSystem || role.reliefId === null) {
        throw new ApiError(httpStatus.FORBIDDEN, 'Cannot edit Global Default Roles. Please create a custom role instead.');
    }

    if (role.reliefId !== parseInt(reliefId, 10)) {
        throw new ApiError(httpStatus.FORBIDDEN, 'Role does not belong to this intervention');
    }

    // Edge Case: Self-lockout prevention
    if (requestingUserId) {
        const isSelfAssigned = await ReliefMember.findOne({
            where: { reliefId, userId: requestingUserId, reliefRoleId: roleId },
        });
        if (isSelfAssigned) {
            throw new ApiError(httpStatus.BAD_REQUEST, 'You cannot modify the role you are currently assigned to. Please ask another manager to perform this action.');
        }
    }

    if (updateBody.name) {
        const duplicate = await ReliefRole.findOne({
            where: {
                reliefId,
                name: updateBody.name,
                id: { [Op.ne]: roleId },
            },
        });
        if (duplicate) {
            throw new ApiError(httpStatus.BAD_REQUEST, 'Role name already exists');
        }
    }

    // Update Permissions
    if (updateBody.permissions) {
        const validPermissions = await Permission.count({
            where: {
                id: { [Op.in]: updateBody.permissions },
                isRelief: true,
            },
        });

        if (validPermissions !== updateBody.permissions.length) {
            throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid permissions supplied');
        }

        await role.setPermissions(updateBody.permissions);
    }

    Object.assign(role, updateBody);
    await role.save();

    return getReliefRoleById(role.id);
};

/**
 * Delete a custom relief role
 * @param {Number} reliefId
 * @param {Number} roleId
 * @param {Number} requestingUserId
 * @returns {Promise<void>}
 */
const deleteReliefRole = async (reliefId, roleId, requestingUserId) => {
    const role = await getReliefRoleById(roleId);

    if (!role) {
        throw new ApiError(httpStatus.NOT_FOUND, 'Role not found');
    }

    if (role.isSystem || role.reliefId === null) {
        throw new ApiError(httpStatus.FORBIDDEN, 'Cannot delete Global Default Roles');
    }

    if (role.reliefId !== parseInt(reliefId, 10)) {
        throw new ApiError(httpStatus.FORBIDDEN, 'Role does not belong to this intervention');
    }

    // Edge Case: Self-lockout prevention
    if (requestingUserId) {
        const isSelfAssigned = await ReliefMember.findOne({
            where: { reliefId, userId: requestingUserId, reliefRoleId: roleId },
        });
        if (isSelfAssigned) {
            throw new ApiError(httpStatus.BAD_REQUEST, 'You cannot delete the role you are currently assigned to.');
        }
    }

    // Edge Case: Check for active members
    const memberCount = await ReliefMember.count({
        where: { reliefRoleId: roleId },
    });

    if (memberCount > 0) {
        throw new ApiError(httpStatus.BAD_REQUEST, `Cannot delete role. It is currently assigned to ${memberCount} members.`);
    }

    await role.destroy();
};

module.exports = {
    getReliefRoles,
    getReliefRoleById,
    createReliefRole,
    updateReliefRole,
    deleteReliefRole,
};
