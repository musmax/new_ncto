const httpStatus = require('http-status');
const tokenService = require('./token.service');
const userService = require('./user.service');
const { User } = require('../models/user.model');
const { Token } = require('../models/token.model');
const { Role } = require('../models/role.model');
const { Permission } = require('../models/permission.model');
const { Organisation } = require('../models/organisation.model');
const ApiError = require('../utils/ApiError');
const { tokenTypes } = require('../config/tokens');
const { sendVerificationEmail, sendLoginTokenEmail } = require('./email.service');

/**
 * Login with username and password
 * @param {string} email
 * @param {string} password
 * @returns {Promise<User>}
 */
const loginUserWithEmailAndPassword = async (emailOrUsername, password) => {
  // check if username or email exists
  const user = await userService.getUserByEmailOrUsername(emailOrUsername);
  if (!user || !(await userService.isPasswordMatch(password, user.dataValues))) {
    throw new ApiError(httpStatus.UNAUTHORIZED, 'Incorrect email/username or password');
  }
  delete user.dataValues.password;

  // update last login
  await User.update({ lastLogin: new Date() }, { where: { id: user.dataValues.id } });
  return user;
};

/**
 * Logout
 * @param {string} refreshToken
 * @returns {Promise}
 */
const logout = async (refreshToken) => {
  const refreshTokenDoc = await Token.findOne({
    where: { token: refreshToken, type: tokenTypes.REFRESH, blacklisted: false },
  });
  if (!refreshTokenDoc) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Not found');
  }
  await refreshTokenDoc.destroy();
};

/**
 * Refresh auth tokens
 * @param {string} refreshToken
 * @returns {Promise<Object>}
 */
const refreshAuth = async (refreshToken) => {
  try {
    const refreshTokenDoc = await tokenService.verifyToken(refreshToken, tokenTypes.REFRESH);
    const user = await userService.getUserById(refreshTokenDoc.dataValues.userId);
    if (!user) {
      throw new Error();
    }
    await refreshTokenDoc.destroy();
    return tokenService.generateAuthTokens(user.dataValues.id);
  } catch (error) {
    throw new ApiError(httpStatus.UNAUTHORIZED, 'Please authenticate');
  }
};

/**
 * Reset password
 * @param {string} resetPasswordToken
 * @param {string} newPassword
 * @returns {Promise}
 */
const resetPassword = async (resetPasswordToken, newPassword) => {
  try {
    const resetPasswordTokenDoc = await tokenService.verifyToken(resetPasswordToken, tokenTypes.RESET_PASSWORD);
    const user = await userService.getUserById(resetPasswordTokenDoc.userId);
    if (!user) {
      throw new Error();
    }
    await userService.updateUserById(user.id, { password: newPassword });
    await Token.destroy({ where: { userId: user.id, type: tokenTypes.RESET_PASSWORD } });
  } catch (error) {
    throw new ApiError(httpStatus.UNAUTHORIZED, 'Password reset failed');
  }
};

/**
 * Verify email
 * @param {string} verifyEmailToken
 * @returns {Promise}
 */
const verifyEmail = async (verifyEmailToken) => {
  try {
    const verifyEmailTokenDoc = await tokenService.verifyToken(verifyEmailToken, tokenTypes.VERIFY_EMAIL);
    const user = await userService.getUserById(verifyEmailTokenDoc.dataValues.userId);
    if (!user) {
      throw new Error();
    }
    await Token.destroy({ where: { userId: user.id, type: tokenTypes.VERIFY_EMAIL } });
    await userService.updateUserById(user.id, { isEmailVerified: true });
    await userService.sendUserWelcomeEmail(user);
  } catch (error) {
    throw new ApiError(httpStatus.UNAUTHORIZED, 'Email verification failed');
  }
};

/**
 * Extract permissions
 * @param {Object} user
 */
const extractPermissions = (user) => {
  const permissions = [];
  const roles = user.roles.map((role) => role.dataValues.name);
  user.roles.map((role) =>
    role.dataValues.permissions.map((permission) => {
      // push only if not exists
      if (!permissions.find((p) => p.name === permission.name)) {
        permissions.push({
          name: permission.name,
          value: permission.value,
        });
      }
      return null;
    })
  );
  const userType = user.dataValues.userType;

  return { roles, permissions, userType };
};

/**
 * Handle send email verification token
 * @param {Object} user
 * @returns {Promise<void>}
 */
const handleSendEmailVerificationToken = async (user) => {
  // generate token
  const token = await tokenService.generateVerifyEmailToken(user);

  // send email verification token
  await sendVerificationEmail(user.email, token);

  return {
    success: true,
    message: 'Email verification token sent',
  };
};

/**
 * Request login token - Step 1: Validate credentials and return 6-digit token
 * @param {string} emailOrUsername
 * @param {string} password
 * @returns {Promise<Object>}
 */
const requestLoginToken = async (emailOrUsername, password) => {
  // Validate credentials
  const user = await loginUserWithEmailAndPassword(emailOrUsername, password);

  if (!user.isEmailVerified) {
    throw new ApiError(httpStatus.UNAUTHORIZED, 'Please verify your email to login');
  }

  // lets see if the user belong to an organisation
  const organisation = await Organisation.findOne({ where: { id: user.dataValues.organizationId, isDefault: false} });
  if (organisation) {
    // Only force password change for organisation-owned default accounts (temp password onboarding)
    if (user.organisationOwned && !user.hasChangedPassword) {
      throw new ApiError(httpStatus.UNAUTHORIZED, 'Please change your password before logging in');
    }
  }

  // Generate 6-digit login token
  const loginToken = await tokenService.generateLoginTokenForUser(user.dataValues.id);

  // TODO: Uncomment when email service is available
  await sendLoginTokenEmail(user.dataValues.email, loginToken);

  return {
    success: true,
    message: 'Login token generated successfully',
    email: user.dataValues.email,
    token: loginToken, // Return token to frontend (temporary - until email service is up)
  };
};

/**
 * Login with token - Step 2: Verify token and complete login
 * @param {string} emailOrUsername
 * @param {string} token
 * @returns {Promise<User>}
 */
const loginWithToken = async (emailOrUsername, token) => {
  // Get user by email or username
  const user = await userService.getUserByEmailOrUsername(emailOrUsername);
  if (!user) {
    throw new ApiError(httpStatus.UNAUTHORIZED, 'Invalid email/username or token');
  }

  if (!user.isEmailVerified) {
    throw new ApiError(httpStatus.UNAUTHORIZED, 'Please verify your email to login');
  }

  // Verify the login token
  await tokenService.verifyLoginToken(token, user.dataValues.id);

  // Update last login
  await User.update({ lastLogin: new Date() }, { where: { id: user.dataValues.id } });

  delete user.dataValues.password;
  return user;
};

/**
 * Change password for organisation user
 * @param {string} email
 * @param {string} newPassword
 * @param {string} confirmPassword
 * @returns {Promise<void>}
 */
const changeOrgPassword = async (email, newPassword, confirmPassword) => {
  // Validate passwords match
  if (newPassword !== confirmPassword) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Passwords do not match');
  }

  // Find organisation user by email
  const user = await User.findOne({
    where: { email, organisationOwned: true },
  });

  if (!user) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Organisation user not found');
  }

  // Update password
  await userService.updateUserById(user.id, {
    password: newPassword,
    hasChangedPassword: true,
  });
};

/**
 * Login organisation user with email and password
 * @param {string} email
 * @param {string} password
 * @returns {Promise<User>}
 */
const loginOrgUser = async (email, password) => {
  // Find organisation user by email
  const user = await User.findOne({
    where: { email, organisationOwned: true },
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
      {
        model: Organisation,
        as: 'organisation',
        attributes: ['id', 'name'],
      },
    ],
  });

  if (!user || !(await userService.isPasswordMatch(password, user.dataValues))) {
    throw new ApiError(httpStatus.UNAUTHORIZED, 'Incorrect email or password');
  }

  // Check if password has been changed
  if (!user.hasChangedPassword) {
    throw new ApiError(httpStatus.UNAUTHORIZED, 'Please change your password before logging in');
  }

  delete user.dataValues.password;

  // Update last login
  await User.update({ lastLogin: new Date() }, { where: { id: user.dataValues.id } });
  return user;
};

module.exports = {
  loginUserWithEmailAndPassword,
  logout,
  refreshAuth,
  resetPassword,
  verifyEmail,
  extractPermissions,
  handleSendEmailVerificationToken,
  requestLoginToken,
  loginWithToken,
  changeOrgPassword,
  loginOrgUser,
};
