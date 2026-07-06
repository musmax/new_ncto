const nodemailer = require('nodemailer');
const config = require('../config/config');
const logger = require('../config/logger');
const { User } = require('../models/user.model');
const { convertTemplateToMessage, getMessageTemplateByTitle } = require('./message_template.service');
const { wrapEmailContent } = require('../utils/emailLayout');

const transport = nodemailer.createTransport(config.email.smtp);
/* istanbul ignore next */
if (config.env !== 'test') {
  transport
    .verify()
    .then(() => logger.info('Connected to email server'))
    .catch(() => logger.warn('Unable to connect to email server. Make sure you have configured the SMTP options in .env'));
}

/**
 * Send an email
 * @param {string} to
 * @param {string} subject
 * @param {string} text
 * @param {string} [html]
 * @returns {Promise}
 */
const sendEmail = async (to, subject, text, html) => {
  try {
    const msg = { from: config.email.from, to, subject, text };
    if (html) {
      msg.html = html;
    }
    await transport.sendMail(msg);
  } catch (error) {
    logger.info(error);
  }
};

/**
 * Send an email using a message template
 * @param {string} to - Recipient email
 * @param {string} templateTitle - Title of the message template
 * @param {Object} data - Key-value pairs for template variable replacement
 * @returns {Promise}
 */
const sendTemplatedEmail = async (to, templateTitle, data) => {
  try {
    const template = await getMessageTemplateByTitle(templateTitle);
    const { emailSubject, emailBody } = template.dataValues;

    const text = await convertTemplateToMessage(emailBody, data);
    const html = wrapEmailContent(text);
    await sendEmail(to, emailSubject, text, html);
  } catch (error) {
    logger.error(`Failed to send templated email (${templateTitle}) to ${to}:`, error);
  }
};

/**
 * Send reset password email
 * @param {string} to
 * @param {string} token
 * @returns {Promise}
 */
const sendResetPasswordEmail = async (to, token) => {
  const user = await User.findOne({ where: { email: to } });
  const data = {
    firstName: user?.dataValues?.firstName || 'User',
    token,
  };

  await sendTemplatedEmail(to, 'Reset_Password', data);
};

/**
 * Send verification email
 * @param {string} to
 * @param {string} token
 * @returns {Promise}
 */
const sendVerificationEmail = async (to, token) => {
  // replace this url with the link to the email verification page of your front-end app
  const verificationEmailUrl = `http://link-to-app/verify-email?token=${token}`;

  await sendTemplatedEmail(to, 'Verification_Email', {
    verificationEmailUrl,
  });
};

/**
 * Send login token email
 * @param {string} to
 * @param {string} token
 * @returns {Promise}
 */
const sendLoginTokenEmail = async (to, token) => {
  const user = await User.findOne({ where: { email: to } });

  await sendTemplatedEmail(to, 'Login_Token', {
    firstName: user?.dataValues?.firstName || 'User',
    token,
  });
};

module.exports = {
  transport,
  sendEmail,
  sendTemplatedEmail,
  sendResetPasswordEmail,
  sendVerificationEmail,
  sendLoginTokenEmail,
};
