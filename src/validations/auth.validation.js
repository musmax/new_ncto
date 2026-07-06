const Joi = require('joi');
const { password } = require('./custom.validation');

const register = {
  body: Joi.object().keys({
    email: Joi.string().required().email(),
    password: Joi.string().required().custom(password),
    firstName: Joi.string().required(),
    username: Joi.string().required(),
    phoneNumber: Joi.string(),
    lastName: Joi.string().required(),
    userType: Joi.string().valid('user', 'admin', 'ncto', 'client').default('user'),
    role: Joi.string().valid('user').default('user'),
    isEmailVerified: Joi.boolean().default(false),
  }),
};

const login = {
  body: Joi.object().keys({
    email: Joi.string(),
    username: Joi.string(),
    token: Joi.string().length(6).pattern(/^[0-9]+$/).required().messages({
      'string.length': 'Token must be exactly 6 digits',
      'string.pattern.base': 'Token must contain only numbers',
    }),
  }).or('email', 'username').messages({
    'object.missing': 'Either email or username is required',
  }),
};

const requestLoginToken = {
  body: Joi.object().keys({
    email: Joi.string(),
    username: Joi.string(),
    password: Joi.string().required(),
  }).or('email', 'username').messages({
    'object.missing': 'Either email or username is required',
  }),
};

const logout = {
  body: Joi.object().keys({
    refreshToken: Joi.string().required(),
  }),
};

const refreshTokens = {
  body: Joi.object().keys({
    refreshToken: Joi.string().required(),
  }),
};

const forgotPassword = {
  body: Joi.object().keys({
    email: Joi.string().email().required(),
  }),
};

const resetPassword = {
  query: Joi.object().keys({
    token: Joi.string().required(),
  }),
  body: Joi.object().keys({
    password: Joi.string().required().custom(password),
  }),
};

const sendVerificationEmail = {
  query: Joi.object().keys({
    email: Joi.string().required(),
  }),
};

const verifyEmail = {
  query: Joi.object().keys({
    token: Joi.string().required(),
  }),
};

const changeOrgPassword = {
  body: Joi.object().keys({
    email: Joi.string().email().required(),
    newPassword: Joi.string().required().custom(password),
    confirmPassword: Joi.string().required().custom(password),
  }),
};

const loginOrg = {
  body: Joi.object().keys({
    email: Joi.string().email().required(),
    password: Joi.string().required(),
  }),
};

module.exports = {
  register,
  login,
  requestLoginToken,
  logout,
  refreshTokens,
  forgotPassword,
  resetPassword,
  verifyEmail,
  sendVerificationEmail,
  changeOrgPassword,
  loginOrg,
};
