const Joi = require('joi');

const attachmentSchema = Joi.object({
  title: Joi.string().trim().min(1).required(),
  url: Joi.string().trim().uri().required(),
});

const grmStatus = Joi.string().valid('open', 'closed', 'in-progress', 'deleted');

const fetchAllComplaints = {
  query: Joi.object().keys({
    title: Joi.string().trim(),
    status: grmStatus,
    issueTrackerId: Joi.string().trim(),
    complainantName: Joi.string().trim(),
    nidhh: Joi.string().trim(),
    startDate: Joi.date().iso(),
    endDate: Joi.date().iso().min(Joi.ref('startDate')),
    page: Joi.number().min(1),
    paginate: Joi.number().min(1).max(100),
    sortBy: Joi.string().valid('createdAt', 'updatedAt', 'title', 'status').default('createdAt'),
    sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
  }),
};

const fetchComplaintById = {
  params: Joi.object().keys({
    complaintId: Joi.number().integer().required(),
  }),
};

const createComplaint = {
  body: Joi.object()
    .keys({
      issue_tracker_id: Joi.string().trim().min(3).max(32),
      tracker_id: Joi.string().trim().min(3).max(32),
      title: Joi.string().trim().min(1).max(255).required(),
      description: Joi.string().trim().allow('', null),
      attachments: Joi.array().items(attachmentSchema).allow(null),
    })
    .or('issue_tracker_id', 'tracker_id'),
};

const updateComplaintById = {
  params: Joi.object().keys({
    complaintId: Joi.number().integer().required(),
  }),
  body: Joi.object()
    .keys({
      title: Joi.string().trim().min(1).max(255),
      description: Joi.string().trim().allow('', null),
      attachments: Joi.array().items(attachmentSchema).allow(null),
      status: grmStatus,
      resolution_note: Joi.string().trim().allow('', null),
    })
    .min(1),
};

const deleteComplaintById = {
  params: Joi.object().keys({
    complaintId: Joi.number().integer().required(),
  }),
};

const getStatusCounts = {
  query: Joi.object().keys({
    startDate: Joi.date().iso(),
    endDate: Joi.date().iso().min(Joi.ref('startDate')),
  }),
};

module.exports = {
  fetchAllComplaints,
  fetchComplaintById,
  createComplaint,
  updateComplaintById,
  deleteComplaintById,
  getStatusCounts,
};
