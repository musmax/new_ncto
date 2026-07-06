const httpStatus = require('http-status');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Op } = require('sequelize');
const ApiError = require('../utils/ApiError');
const { User } = require('../models/user.model');
const { Role } = require('../models/role.model');
const { Permission } = require('../models/permission.model');
const { Organisation } = require('../models/organisation.model');
const logger = require('../config/logger');
const emailService = require('./email.service');
const config = require('../config/config');
const { deleteUploadedFile } = require('./upload.service');
const { checkOrganisationByName } = require('./organisation.service');
const { sequelize } = require('../config/database');


/**
 * Check if email is taken
 * @param {string} email - The user's email
 * @returns {Promise<boolean>}
 */
const isEmailTaken = async function (email) {
  const user = await User.findOne({ where: { email } });
  return !!user;
};

/**
 * Check if username is taken
 * @param {string} username
 * @returns {Promise<boolean>}
 */
const isUsernameTaken = async function (username, userId = null) {
  const user = await User.findOne({
    where: {
      username,
      // if userId is passed in, then check for username except the user with userId
      ...(userId && { id: { [Op.ne]: userId } }),
    },
  });
  return !!user;
};

/**
 * Check if password matches the user's password
 * @param {string} password
 * @returns {Promise<boolean>}
 */
const isPasswordMatch = async function (password, user) {
  const comp = bcrypt.compareSync(password, user.password);
  logger.info(comp);
  return comp;
};

/**
 * Get user by id
 * @param {ObjectId} id
 * @returns {Promise<User>}
 */
const getUserById = async (id) => {
  return User.findByPk(id, {
    include: [
      {
        model: Role,
        as: 'roles',
        attributes: ['name'],
        through: { attributes: [] },
        include: [
          {
            model: Permission,
            attributes: { exclude: ['createdAt', 'updatedAt'] },
            through: { attributes: [] },
          },
        ],
      },
      // include organisation
      {
        model: Organisation,
        as: 'organisation',
        attributes: ['id', 'name'],
      },
    ],
  });
};

const sendUserWelcomeEmail = async (user) => {
  await emailService.sendTemplatedEmail(user.email, 'Welcome_Email', {
    firstName: user.firstName,
  });
};

/**
 * Create a user
 * @param {Object} userBody
 * @param {string} userBody.email
 * @param {string} userBody.password
 * @param {string} userBody.firstName
 * @param {string} userBody.lastName
 * @param {string} userBody.username
 * @param {string} userBody.userType
 * @param {number[]} userBody.role
 * @returns {Promise<User>}
 */
const createUser = async (userBody) => {
  // extact user role
  const { role, ...userProfile } = userBody;

  // check if email is taken
  if (await isEmailTaken(userProfile.email)) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Email already taken');
  }

  // check if username is taken
  if (await isUsernameTaken(userProfile.username)) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Username already taken');
  }

  // get the user role
  const FoundRole = await Role.findAll({
    where: {
      id: role,
    },
  });

  // eslint-disable-next-line no-param-reassign
  userProfile.password = bcrypt.hashSync(userProfile.password, 8);
  const user = await User.create(userProfile);

  // set the user role
  await user.setRoles(FoundRole);

  // send welcome email
  await sendUserWelcomeEmail(user);
  // lets automatically verify their email for now
  await user.update({ isEmailVerified: true });

  // lets automatically assign the user to the default organisation
  // this is temporary till we figure out how onboarding will eventually flow on the platform
  const defaultOrganisation = await Organisation.findOne({ where: { isDefault: true } });
  if (defaultOrganisation) {
    await user.setOrganisation(defaultOrganisation.id);
  }

  // return user object with role
  return getUserById(user.id);

  // send email verification token
  // return handleSendEmailVerificationToken(user);
};

/**
 * Query for users
 * @param {Object} filter - filter
 * @param {Object} options - Query options
 * @param {number} [filter.firstName] - filter firstname
 * @param {number} [current.limit] - Maximum number of results per page (default = 25)
 * @param {number} [current.page] - The row to start from (default = 0)
 * @returns {Promise<QueryResult>}
 */
const queryUsers = async (filter, current) => {
  // get user and include their roles
  const options = {
    attributes: { exclude: ['password'] },
    page: current.page, // Default 1
    paginate: current.limit, // Default 25
    where: {
      firstName: {
        [Op.like]: `%${filter.firstName || ''}%`,
      },
      lastName: {
        [Op.like]: `%${filter.lastName || ''}%`,
      },
      organizationId: {
        [Op.eq]: filter.organisationId || null,
      },
      isDeleted: false, // only get users that are not deleted
    },
    include: [
      {
        model: Role,
        as: 'roles',
        attributes: ['name'],
        through: { attributes: [] },
        include: [
          {
            model: Permission,
            attributes: { exclude: ['createdAt', 'updatedAt'] },
            through: { attributes: [] },
          },
        ],
      },
    ],
  };
  const { docs, pages, total } = await User.paginate(options);
  return { users: docs, limit: options.paginate, totalPages: pages, totalResults: total };
};

/**
 * Get user by email
 * @param {string} email
 * @returns {Promise<User>}
 */
const getUserByEmail = async (email) => {
  return User.findOne({
    where: { email },
    include: [
      {
        model: Role,
        as: 'roles',
        attributes: ['name'],
        through: { attributes: [] },
        include: [
          {
            model: Permission,
            attributes: { exclude: ['createdAt', 'updatedAt'] },
            through: { attributes: [] },
          },
        ],
      },
      // include organisation
      {
        model: Organisation,
        as: 'organisation',
        attributes: ['id', 'name'],
      },
    ],
  });
};

/**
 * Get user by email or username
 * @param {Object} emailOrUsername
 * @param {string} emailOrUsername.email - optional
 * @param {string} emailOrUsername.username - optional
 * @returns {Promise<User>}
 */
const getUserByEmailOrUsername = async (emailOrUsername) => {
  return User.findOne({
    where: {
      ...emailOrUsername,
    },
    include: [
      {
        model: Role,
        as: 'roles',
        attributes: ['name'],
        through: { attributes: [] },
        include: [
          {
            model: Permission,
            attributes: { exclude: ['createdAt', 'updatedAt'] },
            through: { attributes: [] },
          },
        ],
      },
      // include organisation
      {
        model: Organisation,
        as: 'organisation',
        attributes: ['id', 'name'],
      },
    ],
  });
};

/**
 * Update user by id
 * @param {ObjectId} userId
 * @param {Object} updateBody
 * @param {Object} currentUser
 * @returns {Promise<User>}
 */
const updateUserById = async (userId, updateBody) => {
  const { role, countryId, languageIds, ...userProfile } = updateBody;
  const user = await getUserById(userId);

  if (!user) {
    throw new ApiError(httpStatus.NOT_FOUND, 'User not found');
  }

  if (userProfile.email && userProfile.email !== user.email && (await isEmailTaken(userProfile.email, userId))) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Email already taken');
  }

  // check if username is taken
  if (
    userProfile.username &&
    userProfile.username !== user.username &&
    (await isUsernameTaken(userProfile.username, userId))
  ) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Username already taken');
  }

  // if password is updated, hash it
  if (userProfile.password) {
    // eslint-disable-next-line no-param-reassign
    userProfile.password = bcrypt.hashSync(userProfile.password, 8);
  }

  // if profile image is updated, delete the old one
  if (userProfile.profileImage !== user.profileImage) {
    await deleteUploadedFile(user.profileImage);
  }

  // if role is updated, get the role
  if (role) {
    // get the new role
    const userRole = await Role.findAll({ where: { id: role.map((r) => r) } });

    // confirm the role passed is valid
    if (userRole.length !== role.length) {
      throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid role');
    }

    // remove existing role
    await user.removeRoles();
    // set the new role
    await user.setRoles(userRole);
  }

  Object.assign(user, { ...userProfile, countryId });
  await user.save();
  return getUserById(userId);
};

/**
 * Delete user by id
 * @param {ObjectId} userId
 * @returns {Promise<User>}
 */
const deleteUserById = async (userId) => {
  const user = await getUserById(userId);
  if (!user) {
    throw new ApiError(httpStatus.NOT_FOUND, 'User not found');
  }

  await user.update({ isDeleted: 'true' });
  return user;
};

/**
 * Update user password
 * @param {ObjectId} userId
 * @param {Object} updateBody
 * @param {String} updateBody.oldPassword
 * @param {String} updateBody.newPassword
 * @returns {Promise<User>}
 */
const updateUserPassword = async (userId, updateBody) => {
  const user = await getUserById(userId);

  if (!user) {
    throw new ApiError(httpStatus.NOT_FOUND, 'User not found');
  }

  if (!(await isPasswordMatch(updateBody.oldPassword, user.dataValues))) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Incorrect password');
  }

  // eslint-disable-next-line no-param-reassign
  updateBody.password = bcrypt.hashSync(updateBody.newPassword, 8);

  Object.assign(user, updateBody);
  await user.save();

  return {
    success: true,
    message: 'Password updated successfully',
  };
};

const addOrganisation = async (organisationBody, createdBy) => {
  const transaction = await sequelize.transaction();
  try {
    await checkOrganisationByName(organisationBody.name);

    // lets see if the email is already taken
    if (await isEmailTaken(organisationBody.email)) {
      throw new ApiError(httpStatus.BAD_REQUEST, 'Email already taken');
    }
    // lets see if the username is already taken
    if (await isUsernameTaken(organisationBody.email.split('@')[0])) {
      throw new ApiError(httpStatus.BAD_REQUEST, 'Username already taken');
    }

    const organisation = await Organisation.create(
      { ...organisationBody, createdBy: createdBy.id },
      { transaction }
    );

    // lets now create the default user account for the organisation
    const user = await User.create({
      firstName: organisationBody.name,
      lastName: organisationBody.name,
      email: organisationBody.email,
      password: bcrypt.hashSync('password1', 8),
      username: organisationBody.email.split('@')[0],
      isEmailVerified: true,
      userType: 'client',
      organisationOwned: true,
      hasChangedPassword: false,
    }, { transaction });

    // lets assign the user to the organisation
    await user.setOrganisation(organisation.id, { transaction });
    await user.update({ isDefaultOrganisationAccount: true }, { transaction });

    // lets assign the user to the role
    const role = await Role.findOne({ where: { name: 'organisation_manager' } }, { transaction });
    if (role) {
      await user.setRoles([role], { transaction });
    }

    // Commit the transaction
    await transaction.commit();

    // lets notify the user that their account has been created (after transaction commits)
    const setupUrl = `http://localhost:3000/setup-account?email=${encodeURIComponent(user.email)}`;

    await emailService.sendTemplatedEmail(user.email, 'Account_Setup', {
      email: user.email,
      setupUrl,
    });

    // lets return the organisation
    return organisation;
  } catch (error) {
    // Rollback the transaction on error
    await transaction.rollback();
    throw error;
  }
};

/**
 * Encrypt user data
 * @param {Object} userData
 * @returns {Promise<string>}
 */
const encryptData = async (userData) => {
  const encryptedData = await jwt.sign(userData, config.jwt.secret);
  // append secret and delimiter
  return encryptedData + config.userSecret; 
}; 

/**
 * Get users who has a specific permission
 * @param {string} permissionValue - The value of the permission
 * @param {number} [organizationId] - Optional organization ID to filter system roles
 * @param {number} [reliefId] - Optional relief ID to filter relief roles
 * @returns {Promise<User[]>}
 */
const getUsersByPermission = async (permissionValue, organizationId = null, reliefId = null) => {
  const userIds = new Set();

  // 1. Find users with system-wide roles that have the permission
  const systemRoleUsers = await User.findAll({
    where: {
      ...(organizationId && { organizationId }),
      isDeleted: false,
    },
    include: [
      {
        model: Role,
        as: 'roles',
        required: true,
        through: { attributes: [] },
        include: [
          {
            model: Permission,
            required: true,
            where: { value: permissionValue },
            through: { attributes: [] },
          },
        ],
      },
    ],
  });

  systemRoleUsers.forEach((user) => userIds.add(user.id));

  // 2. Find users with relief-specific roles (ReliefRole) that have the permission
  if (reliefId) {
    const { ReliefMember, ReliefRole } = require('../models');
    const reliefRoleUsers = await User.findAll({
      where: { isDeleted: false },
      include: [
        {
          model: ReliefMember,
          as: 'reliefMemberships',
          where: { reliefId },
          required: true,
          include: [
            {
              model: ReliefRole,
              as: 'reliefRole',
              required: true,
              include: [
                {
                  model: Permission,
                  required: true,
                  where: { value: permissionValue },
                  through: { attributes: [] },
                },
              ],
            },
          ],
        },
      ],
    });
    reliefRoleUsers.forEach((user) => userIds.add(user.id));
  }

  if (userIds.size === 0) return [];

  return User.findAll({
    where: { id: { [Op.in]: Array.from(userIds) } },
    attributes: { exclude: ['password'] },
  });
};

module.exports = {
  createUser,
  queryUsers,
  getUserById,
  getUserByEmail,
  updateUserById,
  deleteUserById,
  isPasswordMatch,
  getUserByEmailOrUsername,
  isEmailTaken,
  isUsernameTaken,
  encryptData,
  updateUserPassword,
  sendUserWelcomeEmail,
  addOrganisation,
  getUsersByPermission,
};
