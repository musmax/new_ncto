const Joi = require('joi');

const attachmentSchema = Joi.object({
  title: Joi.string().trim().min(1).required(),
  url: Joi.string().trim().uri().required(),
});

const createIssue = {
  body: Joi.object().keys({
    complainant_name: Joi.string().trim().min(1).max(255).required(),
    complainant_email: Joi.string().trim().email().allow('', null),
    nidhh: Joi.string().trim().allow('', null),
    title: Joi.string().trim().min(1).max(255).required(),
    description: Joi.string().trim().allow('', null),
    attachments: Joi.array().items(attachmentSchema).allow(null),
  }),
};

const trackerIdParam = Joi.string().trim().min(3).max(32).required();

const fetchIssueByTrackerId = {
  params: Joi.object().keys({
    trackerId: trackerIdParam,
  }),
};

const updateIssueByTrackerId = {
  params: Joi.object().keys({
    trackerId: trackerIdParam,
  }),
  body: Joi.object()
    .keys({
      complainant_name: Joi.string().trim().min(1).max(255),
      complainant_email: Joi.string().trim().email().allow('', null),
      nidhh: Joi.string().trim().allow('', null),
    })
    .min(1),
};

module.exports = {
  createIssue,
  fetchIssueByTrackerId,
  updateIssueByTrackerId,
};
