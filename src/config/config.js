const dotenv = require('dotenv');
const path = require('path');
const Joi = require('joi');

dotenv.config({ path: path.join(__dirname, '../../.env') });

const envVarsSchema = Joi.object()
  .keys({
    NODE_ENV: Joi.string().valid('production', 'development', 'test').required(),
    PORT: Joi.number().default(3000),
    DB_URL: Joi.string().required().description('DB url'),
    JWT_SECRET: Joi.string().required().description('JWT secret key'),
    JWT_ACCESS_EXPIRATION_MINUTES: Joi.number().default(30).description('minutes after which access tokens expire'),
    JWT_REFRESH_EXPIRATION_DAYS: Joi.number().default(30).description('days after which refresh tokens expire'),
    JWT_RESET_PASSWORD_EXPIRATION_MINUTES: Joi.number()
      .default(10)
      .description('minutes after which reset password token expires'),
    JWT_VERIFY_EMAIL_EXPIRATION_MINUTES: Joi.number()
      .default(10)
      .description('minutes after which verify email token expires'),
    SMTP_HOST: Joi.string().description('server that will send the emails'),
    SMTP_PORT: Joi.number().description('port to connect to the email server'),
    SMTP_USERNAME: Joi.string().description('username for email server'),
    SMTP_PASSWORD: Joi.string().description('password for email server'),
    EMAIL_FROM: Joi.string().description('the from field in the emails sent by the app'),
    CLOUD_NAME: Joi.string().description('Cloudinary cloud name'),
    CLOUDINARY_API_KEY: Joi.string().description('Cloudinary api key'),
    CLOUDINARY_API_SECRET: Joi.string().description('Cloudinary api secret'),
    USER_SECRET: Joi.string().description('User secret'),
    REDIS_HOST: Joi.string().default('localhost').description('Redis host'),
    REDIS_PORT: Joi.number().default(6379).description('Redis port'),
    REDIS_PASSWORD: Joi.string().allow('').description('Redis password'),
    REMITA_BASE_URL: Joi.string().description('Remita API base URL (integration status/details)'),
    REMITA_RPG_BASE_URL: Joi.string().description('Remita RPG base URL (non-financial bulk initiate)'), 
    REMITA_TOKEN_URL: Joi.string().allow('').description('Remita token endpoint (optional override, e.g. for custom auth URL)'),
    REMITA_BEARER_TOKEN: Joi.string().allow('').description('Remita Bearer token for non-financial API (optional, use REMITA_USERNAME/PASSWORD to fetch if not set)'),
    // RITS v3 credentials (for connect-gateway API)
    REMITA_USERNAME: Joi.string().description('Remita username (RITS v3)'),
    REMITA_PASSWORD: Joi.string().description('Remita password (RITS v3)'),
    // RITS v2 credentials (for bulk payment API)
    REMITA_MERCHANT_ID: Joi.string().description('Remita merchant ID (RITS v2)'),
    REMITA_API_KEY: Joi.string().description('Remita API key (RITS v2)'),
    REMITA_API_TOKEN: Joi.string().description('Remita API token (RITS v2)'),
    REMITA_ENCRYPTION_KEY: Joi.string().description('Remita encryption key (RITS v2)'),
    REMITA_ENCRYPTION_IV: Joi.string().description('Remita encryption IV (RITS v2)'),
    // Legacy/Alternative naming
    REMITA_SECRET_KEY: Joi.string().description('Remita secret key (alternative to API token)'),
    REMITA_SERVICE_TYPE_ID: Joi.string().description('Remita service type ID'),
  })
  .unknown();

const { value: envVars, error } = envVarsSchema.prefs({ errors: { label: 'key' } }).validate(process.env);

if (error) {
  throw new Error(`Config validation error: ${error.message}`);
}

module.exports = {
  env: envVars.NODE_ENV,
  port: envVars.PORT,
  sequelize: {
    url: envVars.DB_URL + (envVars.NODE_ENV === 'test' ? '-test' : ''),
    host: envVars.DB_HOST,
    database: envVars.DB_NAME,
    user: envVars.DB_USER,
    password: envVars.DB_PASSWORD,
    dialect: envVars.DIALECT,
  },
  jwt: {
    secret: envVars.JWT_SECRET,
    accessExpirationMinutes: envVars.JWT_ACCESS_EXPIRATION_MINUTES,
    refreshExpirationDays: envVars.JWT_REFRESH_EXPIRATION_DAYS,
    resetPasswordExpirationMinutes: envVars.JWT_RESET_PASSWORD_EXPIRATION_MINUTES,
    verifyEmailExpirationMinutes: envVars.JWT_VERIFY_EMAIL_EXPIRATION_MINUTES,
  },
  cloudinary: {
    CLOUD_NAME: envVars.CLOUD_NAME,
    CLOUDINARY_API_KEY: envVars.CLOUDINARY_API_KEY,
    CLOUDINARY_API_SECRET: envVars.CLOUDINARY_API_SECRET,
  },
  email: {
    smtp: {
      host: envVars.SMTP_HOST,
      port: envVars.SMTP_PORT,
      auth: {
        user: envVars.SMTP_USERNAME,
        pass: envVars.SMTP_PASSWORD,
      },
    },
    from: envVars.EMAIL_FROM,
  },
  userSecret: envVars.USER_SECRET,
  redis: {
    host: envVars.REDIS_HOST,
    port: envVars.REDIS_PORT,
    password: envVars.REDIS_PASSWORD || undefined,
  },
  remita: {
    baseUrl: envVars.REMITA_BASE_URL,
    rpgBaseUrl: (envVars.REMITA_RPG_BASE_URL).replace(/\/$/, ''),
    tokenUrl: envVars.REMITA_TOKEN_URL || undefined,
    bearerToken: envVars.REMITA_BEARER_TOKEN || undefined,
    // RITS v2 base URL (for bank list, account enquiry, etc.) - different from connect-gateway
    ritsV2BaseUrl:
      envVars.REMITA_RITS_V2_BASE_URL ||
      (envVars.NODE_ENV === 'production'
        ? envVars.REMITA_RITS_V2_BASE_URL
        : envVars.REMITA_RITS_V2_BASE_DEMO_URL),
    // RITS v3 credentials (for connect-gateway API)
    username: envVars.REMITA_USERNAME,
    password: envVars.REMITA_PASSWORD,
    accountNo: envVars.REMITA_ACCOUNT_NO,
    accountName: envVars.REMITA_ACCOUNT_NAME,
    remitaBankCode: envVars.REMITA_BANK_CODE,
    // RITS v2 credentials (for bulk payment API)
    merchantId: envVars.REMITA_MERCHANT_ID,
    apiKey: envVars.REMITA_API_KEY,
    apiToken: envVars.REMITA_API_TOKEN,
    encryptionKey: envVars.REMITA_ENCRYPTION_KEY,
    encryptionIv: envVars.REMITA_ENCRYPTION_IV,
    // Legacy/Alternative support
    secretKey: envVars.REMITA_SECRET_KEY || envVars.REMITA_API_TOKEN,
    serviceTypeId: envVars.REMITA_SERVICE_TYPE_ID,
    demoUaaTokenUrl: envVars.DEMO_UAA_TOKEN_URL,
    remitaTokenUrl: envVars.REMITA_TOKEN_URL,
    liveBulkPaymentUrl: envVars.LIVE_BULK_PAYMENT,
    liveBulkPaymentStatusUrl: envVars.LIVE_BULK_PAYMENT_STATUS,
    liveActiveBanksUrl: envVars.LIVE_ACTIVE_BANKS,
    liveAccountEnquiryUrl: envVars.LIVE_ACCOUNT_ENQUIRY,
  },
};
