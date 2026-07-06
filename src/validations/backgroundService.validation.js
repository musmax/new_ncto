const Joi = require('joi');

const uploadBeneficiaryFile = {
  body: Joi.object().keys({
    reliefId: Joi.number().integer().required(),
    hasBeenVerified: Joi.boolean().optional().default(false),
  }),
};

const getJobStatus = {
  params: Joi.object().keys({
    jobId: Joi.string().required(),
  }),
};

const getAllJobs = {
  query: Joi.object().keys({
    status: Joi.string().valid('completed', 'failed', 'active', 'waiting', 'delayed'),
    page: Joi.number().min(1).default(1),
    limit: Joi.number().min(1).max(100).default(25),
  }),
};

const retryJob = {
  params: Joi.object().keys({
    jobId: Joi.string().required(),
  }),
};

const deleteJob = {
  params: Joi.object().keys({
    jobId: Joi.string().required(),
  }),
};

module.exports = {
  uploadBeneficiaryFile,
  getJobStatus,
  getAllJobs,
  retryJob,
  deleteJob,
};

