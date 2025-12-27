const jwt = require('jsonwebtoken');
const moment = require('moment');
const httpStatus = require('http-status');
const config = require('../config/config');
const userService = require('./user.service');
const { Token } = require('../models/token.model');
const ApiError = require('../utils/ApiError');
const { tokenTypes } = require('../config/tokens');

/**
 * Generate token
 * @param {ObjectId} userId
 * @param {Moment} expires
 * @param {string} type
 * @param {string} [secret]
 * @returns {string}
 */
const generateToken = (userId, expires, type, metaData, secret = config.jwt.secret) => {
  const payload = {
    sub: userId,
    meta: metaData,
    iat: moment().unix(),
    exp: expires.unix(),
    type,
  };
  return jwt.sign(payload, secret);
};

/**
 * Save a token
 * @param {string} token
 * @param {ObjectId} userId
 * @param {Moment} expires
 * @param {string} type
 * @param {boolean} [blacklisted]
 * @returns {Promise<Token>}
 */
const saveToken = async (token, userId, expires, type, blacklisted = false) => {
  const tokenDoc = await Token.create({
    token,
    userId,
    expires: expires.toDate(),
    type,
    blacklisted,
  });
  return tokenDoc;
};

/**
 * Verify token and return token doc (or throw an error if it is not valid)
 * @param {string} token
 * @param {string} type
 * @returns {Promise<Token>}
 */
const verifyToken = async (token, type) => {
  const payload = jwt.verify(token, config.jwt.secret);
  const tokenDoc = await Token.findOne({ where: { token, type, userId: payload.sub, blacklisted: false } });
  if (!tokenDoc) {
    throw new Error('Token not found');
  }
  return tokenDoc;
};

/**
 * Generate auth tokens
 * @param {User} user
 * @returns {Promise<Object>}
 */
const generateAuthTokens = async (user) => {
  const accessTokenExpires = moment().add(config.jwt.accessExpirationMinutes, 'minutes');
  const accessToken = generateToken(user, accessTokenExpires, tokenTypes.ACCESS);

  const refreshTokenExpires = moment().add(config.jwt.refreshExpirationDays, 'days');
  const refreshToken = generateToken(user, refreshTokenExpires, tokenTypes.REFRESH);
  await saveToken(refreshToken, user, refreshTokenExpires, tokenTypes.REFRESH);

  return {
    access: {
      token: accessToken,
      expires: accessTokenExpires.toDate(),
    },
    refresh: {
      token: refreshToken,
      expires: refreshTokenExpires.toDate(),
    },
  };
};

/**
 * Generate reset password token
 * @param {string} email
 * @returns {Promise<string>}
 */
const generateResetPasswordToken = async (email) => {
  const user = await userService.getUserByEmail(email);
  if (!user) {
    throw new ApiError(httpStatus.NOT_FOUND, 'No users found with this email');
  }
  const expires = moment().add(config.jwt.resetPasswordExpirationMinutes, 'minutes');
  const resetPasswordToken = generateToken(user.id, expires, tokenTypes.RESET_PASSWORD, { email });
  await saveToken(resetPasswordToken, user.id, expires, tokenTypes.RESET_PASSWORD);
  return resetPasswordToken;
};

/**
 * Generate verify email token
 * @param {User} user
 * @returns {Promise<string>}
 */
const generateVerifyEmailToken = async (user) => {
  const expires = moment().add(config.jwt.verifyEmailExpirationMinutes, 'minutes');
  const verifyEmailToken = generateToken(user.id, expires, tokenTypes.VERIFY_EMAIL);
  await saveToken(verifyEmailToken, user.id, expires, tokenTypes.VERIFY_EMAIL);
  return verifyEmailToken;
};

/**
 * Generate a 6-digit login token
 * @returns {string}
 */
const generateLoginToken = () => {
  // Generate a random 6-digit number (100000 to 999999)
  return Math.floor(100000 + Math.random() * 900000).toString();
};

/**
 * Generate and save login token
 * @param {number} userId
 * @returns {Promise<string>}
 */
const generateLoginTokenForUser = async (userId) => {
  // Delete any existing login tokens for this user
  await Token.destroy({ where: { userId, type: tokenTypes.LOGIN_TOKEN } });
  
  // Generate 6-digit token
  const loginToken = generateLoginToken();
  
  // Set expiration to 10 minutes
  const expires = moment().add(10, 'minutes');
  
  // Save token
  await saveToken(loginToken, userId, expires, tokenTypes.LOGIN_TOKEN);
  
  return loginToken;
};

/**
 * Verify login token
 * @param {string} token
 * @param {number} userId
 * @returns {Promise<Token>}
 */
const verifyLoginToken = async (token, userId) => {
  const tokenDoc = await Token.findOne({
    where: {
      token,
      userId,
      type: tokenTypes.LOGIN_TOKEN,
      blacklisted: false,
    },
  });
  
  if (!tokenDoc) {
    throw new ApiError(httpStatus.UNAUTHORIZED, 'Invalid or expired login token');
  }
  
  // Check if token has expired
  if (moment().isAfter(moment(tokenDoc.expires))) {
    await tokenDoc.destroy();
    throw new ApiError(httpStatus.UNAUTHORIZED, 'Login token has expired');
  }
  
  // Delete token after successful verification (one-time use)
  await tokenDoc.destroy();
  
  return tokenDoc;
};

module.exports = {
  generateToken,
  saveToken,
  verifyToken,
  generateAuthTokens,
  generateResetPasswordToken,
  generateVerifyEmailToken,
  generateLoginToken,
  generateLoginTokenForUser,
  verifyLoginToken,
};
