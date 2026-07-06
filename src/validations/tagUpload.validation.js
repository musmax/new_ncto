const Joi = require('joi');

const upload = {
  body: Joi.object().keys({
    reliefId: Joi.number().integer().required(),
    tag: Joi.string().trim().min(1).max(128).required(),
  }),
};

const getBreakdown = {
  query: Joi.object().keys({
    reliefId: Joi.number().integer().required(),
    tag: Joi.string().trim().min(1).max(128).required(),
  }),
};

const listTags = {
  query: Joi.object().keys({
    reliefId: Joi.number().integer().required(),
  }),
};

const getStatus = {
  query: Joi.object().keys({
    reliefId: Joi.number().integer().required(),
    tag: Joi.string().trim().min(1).max(128).required(),
  }),
};

const getJobStatus = {
  params: Joi.object().keys({
    jobId: Joi.string().required(),
  }),
};

const getAllJobs = {
  query: Joi.object().keys({
    reliefId: Joi.number().integer().optional(),
    status: Joi.string().valid('queued', 'active', 'completed', 'failed'),
    page: Joi.number().min(1).default(1),
    limit: Joi.number().min(1).max(100).default(25),
  }),
};

const retryJob = {
  params: Joi.object().keys({
    jobId: Joi.string().optional(),
  }),
  query: Joi.object().keys({
    reliefId: Joi.number().integer(),
    tag: Joi.string().trim().min(1).max(128),
  }),
};

const deleteJob = {
  params: Joi.object().keys({
    jobId: Joi.string().optional(),
  }),
  query: Joi.object().keys({
    reliefId: Joi.number().integer(),
    tag: Joi.string().trim().min(1).max(128),
    force: Joi.boolean().truthy('true').falsy('false').default(false),
  }),
};

const deleteTag = {
  query: Joi.object().keys({
    reliefId: Joi.number().integer().required(),
    tag: Joi.string().trim().min(1).max(128).required(),
    force: Joi.boolean().truthy('true').falsy('false').default(false),
  }),
};

const clearJobs = {
  query: Joi.object().keys({
    reliefId: Joi.number().integer().required(),
    status: Joi.string().trim().optional(),
    force: Joi.boolean().truthy('true').falsy('false').default(false),
  }),
};

module.exports = {
  upload,
  getBreakdown,
  listTags,
  getStatus,
  getJobStatus,
  getAllJobs,
  retryJob,
  deleteJob,
  deleteTag,
  clearJobs,
};
