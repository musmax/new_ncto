const httpStatus = require('http-status');
const { Organisation } = require('../models/organisation.model');
const { User } = require('../models/user.model');
const { Role } = require('../models/role.model');
const ApiError = require('../utils/ApiError');
const { buildWhereCondition } = require('../utils/FilterSort');
const { sequelize } = require('../config/database');
const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const emailService = require('./email.service');
const logger = require('../config/logger');

// Helper functions to avoid circular dependency
const isEmailTaken = async (email) => {
  const user = await User.findOne({ where: { email } });
  return !!user;
};

const isUsernameTaken = async (username, userId = null) => {
  const user = await User.findOne({
    where: {
      username,
      ...(userId && { id: { [Op.ne]: userId } }),
    },
  });
  return !!user;
};

/**
 * Fetch all organisations
 */
const fetchAllOrganisations = async (filter, options) => {
  const { docs, pages, total } = await Organisation.paginate({
    where: buildWhereCondition({ ...filter }),
    ...options,
    order: [[options.sortBy, options.sortOrder]],
  });
  return {
    organisations: docs,
    pagination: {
      limit: options.paginate,
      page: options.page,
      totalResults: total,
      totalPages: pages,
    },
  };
};

/**
 * Helper to ensure unique organisation name
 */
const checkOrganisationByName = async (name) => {
  const organisation = await Organisation.findOne({
    where: { name },
  });
  if (organisation) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Organisation already exists');
  }
};

/**
 * Fetch an organisation by id
 */
const fetchOrganisationById = async (id) => {
  return Organisation.findByPk(id, {
    include: [
      {
        association: 'departments',
        as: 'departments',
      },
      {
        association: 'users',
        as: 'users',
        attributes: { exclude: ['password'] },
        include: [
          {
            model: Role,
            as: 'roles',
            attributes: ['id', 'name'],
            through: { attributes: [] },
          },
        ],
      },
    ],
  });
};

/**
 * Create organisation
 */
const createOrganisation = async (organisationBody) => {
  await checkOrganisationByName(organisationBody.name);
  return Organisation.create({ ...organisationBody });
};

/**
 * Update organisation by id
 */
const updateOrganisationById = async (organisationId, updateBody) => {
  const organisation = await fetchOrganisationById(organisationId);
  if (!organisation) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Organisation not found');
  }
  if (updateBody.name && updateBody.name !== organisation.name) {
    await checkOrganisationByName(updateBody.name);
  }
  Object.assign(organisation, updateBody);
  await organisation.save();
  return organisation;
};

/**
 * Delete organisation by id
 */
const deleteOrganisationById = async (organisationId) => {
  const organisation = await fetchOrganisationById(organisationId);
  if (!organisation) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Organisation not found');
  }
  await organisation.destroy();
  return organisation;
};

const addUserToOrganisation = async (organisationId, usersArray) => {
  const transaction = await sequelize.transaction();
  try {
    const organisation = await fetchOrganisationById(organisationId);
    if (!organisation) {
      throw new ApiError(httpStatus.NOT_FOUND, 'Organisation not found');
    }

    const createdUsers = [];
    for (const userBody of usersArray) {
      const role = await Role.findByPk(userBody.role, { transaction });
      if (!role) {
        throw new ApiError(httpStatus.NOT_FOUND, `Role not found for user ${userBody.email}`);
      }

      // Ensure role belongs to this organisation or is a global role
      if (role.organizationId !== null && role.organizationId !== organisation.id) {
        throw new ApiError(httpStatus.BAD_REQUEST, `Role ${role.name} does not belong to this organisation`);
      }

      // ensure email is unique
      if (await isEmailTaken(userBody.email)) {
        throw new ApiError(httpStatus.BAD_REQUEST, `Email ${userBody.email} already taken`);
      }

      // ensure username is unique
      if (await isUsernameTaken(userBody.username)) {
        throw new ApiError(httpStatus.BAD_REQUEST, `Username ${userBody.username} already taken`);
      }

      // ensure password is not empty
      if (!userBody.password) {
        throw new ApiError(httpStatus.BAD_REQUEST, 'Password is required');
      }

      // create the user directly within transaction
      const { role: roleId, ...userProfile } = userBody;
      userProfile.password = bcrypt.hashSync(userBody.password, 8);
      userProfile.isEmailVerified = true; // Auto-verify email for organisation users

      const user = await User.create(userProfile, { transaction });

      await user.setOrganisation(organisation.id, { transaction });
      await user.setRoles([role], { transaction });
      createdUsers.push(user);
    }

    await transaction.commit();

    // Send setup emails to all created users
    const emailPromises = createdUsers.map(async (user) => {
      const setupUrl = `http://localhost:3000/setup-account?email=${encodeURIComponent(user.email)}`;
      try {
        await emailService.sendTemplatedEmail(user.email, 'Account_Setup', {
          email: user.email,
          setupUrl,
        });
        logger.info(`Setup email sent to ${user.email}`);
      } catch (error) {
        logger.error(`Failed to send setup email to ${user.email}:`, error);
      }
    });

    // Fire and forget email sending (optional, but good for performance)
    Promise.all(emailPromises).catch((error) => {
      logger.error('Error occurred while sending organisation user invitation emails:', error);
    });

    return organisation;
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
};

const removeUserFromOrganisation = async (usersArray) => {
  const transaction = await sequelize.transaction();
  try {
    // Group by organisationId to process efficiently
    const orgUserMap = new Map();
    for (const item of usersArray) {
      if (!orgUserMap.has(item.organisationId)) {
        orgUserMap.set(item.organisationId, []);
      }
      orgUserMap.get(item.organisationId).push(item.userId);
    }

    const results = [];
    for (const [orgId, userIds] of orgUserMap) {
      const organisation = await fetchOrganisationById(orgId);
      if (!organisation) {
        throw new ApiError(httpStatus.NOT_FOUND, `Organisation ${orgId} not found`);
      }

      for (const userId of userIds) {
        await organisation.removeUser(userId, { transaction });
      }
      results.push(organisation);
    }

    await transaction.commit();
    return results.length === 1 ? results[0] : results;
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
};

const changeUserRole = async (organisationId, userId, roleId) => {
  const organisation = await fetchOrganisationById(organisationId);
  if (!organisation) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Organisation not found');
  }
  const user = await User.findByPk(userId);
  if (!user) {
    throw new ApiError(httpStatus.NOT_FOUND, 'User not found');
  }
  const role = await Role.findByPk(roleId);
  if (!role) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Role not found');
  }

  // Ensure role belongs to this organisation or is a global role
  if (role.organizationId !== null && role.organizationId !== organisation.id) {
    throw new ApiError(httpStatus.BAD_REQUEST, `Role ${role.name} does not belong to this organisation`);
  }
  await user.addRoles([role]);
  return user;
};



module.exports = {
  fetchAllOrganisations,
  fetchOrganisationById,
  createOrganisation,
  updateOrganisationById,
  deleteOrganisationById,
  checkOrganisationByName,
  addUserToOrganisation,
  removeUserFromOrganisation,
  changeUserRole,
};
