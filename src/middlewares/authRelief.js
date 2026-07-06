const httpStatus = require('http-status');
const ApiError = require('../utils/ApiError');
const { Relief, ReliefMember, ReliefRole, Permission, User, Role } = require('../models');

/**
 * Middleware to authorize access to a specific relief based on permissions
 * @param {String[]} requiredPermissions
 * @returns {Function}
 */
const authRelief = (...requiredPermissions) => async (req, res, next) => {
    const reliefId = req.params.reliefId;

    if (!reliefId) {
        return next(new ApiError(httpStatus.BAD_REQUEST, 'Relief ID is required'));
    }

    if (!req.user) {
        return next(new ApiError(httpStatus.UNAUTHORIZED, 'Please authenticate'));
    }

    // 1. System Admin Bypass
    if (req.user.userType === 'admin') {
        return next();
    }

    try {
        const userId = req.user.id;
        let allUserPermissions = [];
        let hasGlobalAccess = false;

        // 2. Fetch System Roles & Permissions
        const userWithRoles = await User.findByPk(userId, {
            include: [
                {
                    model: Role,
                    as: 'roles',
                    through: { attributes: [] },
                    include: [
                        {
                            model: Permission,
                            through: { attributes: [] },
                        },
                    ],
                },
            ],
        });

        if (userWithRoles && userWithRoles.roles) {
            const systemPermissions = userWithRoles.roles.flatMap((r) =>
                (r.permissions || []).map((p) => p.value)
            );
            allUserPermissions = [...systemPermissions];

            if (systemPermissions.includes('global_relief_access')) {
                hasGlobalAccess = true;
            }
        }

        // 3. Relief creator — often not duplicated in relief_members; still needs access
        const relief = await Relief.findByPk(reliefId, {
            attributes: ['id', 'createdBy', 'organizationId'],
        });
        const uid = Number(userId);
        const isCreator = relief != null && relief.createdBy != null && Number(relief.createdBy) === uid;
        const isOrgRelief =
            relief != null &&
            relief.organizationId != null &&
            req.user.organizationId != null &&
            Number(relief.organizationId) === Number(req.user.organizationId);

        // 4. Fetch Relief Membership & Permissions
        const member = await ReliefMember.findOne({
            where: { reliefId, userId },
            include: [
                {
                    model: ReliefRole,
                    as: 'reliefRole',
                    include: [
                        {
                            model: Permission,
                            through: { attributes: [] },
                        },
                    ],
                },
            ],
        });

        let isMember = false;
        if (member && member.reliefRole) {
            isMember = true;
            const reliefPermissions = (member.reliefRole.permissions || []).map((p) => p.value);
            allUserPermissions = [...new Set([...allUserPermissions, ...reliefPermissions])];
        }

        // 5. Check Access Basis (global role, relief member, creator, or same-org relief as fetchMyReliefs)
        if (!hasGlobalAccess && !isMember && !isCreator && !isOrgRelief) {
            return next(new ApiError(httpStatus.FORBIDDEN, 'You are not a member of this intervention'));
        }

        // 6. Required permissions
        const effectivePermissions = isOrgRelief
            ? [...new Set([...allUserPermissions, 'reliefs.view'])]
            : allUserPermissions;

        if (requiredPermissions.length > 0) {
            const hasPermission =
                isCreator ||
                requiredPermissions.every((requiredP) => effectivePermissions.includes(requiredP));

            if (!hasPermission) {
                return next(new ApiError(httpStatus.FORBIDDEN, 'You do not have the required permissions for this intervention action'));
            }
        }

        next();
    } catch (error) {
        next(error);
    }
};

module.exports = authRelief;
