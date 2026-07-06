const httpStatus = require('http-status');
const crypto = require('crypto');
const { Op } = require('sequelize');
const { sequelize } = require('../config/database');
const { GrmIssue } = require('../models/grmIssue.model');
const { GrmComplainant } = require('../models/grmComplainant.model');
const { User } = require('../models/user.model');
const ApiError = require('../utils/ApiError');

const ADMIN_USER_TYPES = ['admin', 'ncto'];
const GRM_STATUSES = ['open', 'closed', 'in-progress', 'deleted'];

const userSummaryAttributes = ['id', 'firstName', 'lastName', 'email', 'username'];

const complainantAttributes = [
  'id',
  'issue_tracker_id',
  'complainant_name',
  'complainant_email',
  'nidhh',
  'createdAt',
  'updatedAt',
];

const issueIncludes = [
  {
    model: User,
    as: 'creator',
    attributes: userSummaryAttributes,
  },
  {
    model: User,
    as: 'lastUpdater',
    attributes: userSummaryAttributes,
  },
  {
    model: GrmComplainant,
    as: 'complainant',
    attributes: complainantAttributes,
  },
];

const relatedIssueAttributes = ['id', 'title', 'status', 'resolution_note', 'createdAt', 'updatedAt'];

const toPlain = (value) => {
  if (value == null) return value;
  if (Array.isArray(value)) return value.map(toPlain);
  if (typeof value.get === 'function') return value.get({ plain: true });
  return value;
};

const formatIssueTrackerView = (complainant, issues) => ({
  issue_tracker_id: complainant.issue_tracker_id,
  issue: toPlain(complainant),
  complaints: toPlain(issues),
  complaintCount: issues.length,
});

const buildComplainantWhere = (filter = {}) => {
  const where = {};
  if (filter.issueTrackerId) {
    where.issue_tracker_id = String(filter.issueTrackerId).trim();
  }
  if (filter.complainantName) {
    where.complainant_name = { [Op.like]: `%${filter.complainantName}%` };
  }
  if (filter.nidhh) {
    where.nidhh = String(filter.nidhh).trim();
  }
  return where;
};

const buildGrmIssueWhere = (filter = {}) => {
  const where = {};
  const { title, status, startDate, endDate } = filter;

  if (title) {
    where.title = { [Op.like]: `%${title}%` };
  }

  if (status) {
    where.status = status;
  } else {
    where.status = { [Op.ne]: 'deleted' };
  }

  if (startDate || endDate) {
    where.createdAt = {};
    if (startDate) {
      where.createdAt[Op.gte] = new Date(startDate);
    }
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      where.createdAt[Op.lte] = end;
    }
  }

  return where;
};

const generateUniqueTrackerId = async () => {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const year = String(new Date().getFullYear()).slice(-2);
    const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    const issue_tracker_id = `GRM-${year}-${suffix}`;
    const exists = await GrmComplainant.findOne({ where: { issue_tracker_id } });
    if (!exists) return issue_tracker_id;
  }
  throw new ApiError(httpStatus.INTERNAL_SERVER_ERROR, 'Failed to generate issue tracker ID');
};

const findComplainantByTrackerId = async (trackerId) => {
  const issue_tracker_id = String(trackerId || '').trim();
  if (!issue_tracker_id) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'issue_tracker_id is required');
  }

  const complainant = await GrmComplainant.findOne({
    where: { issue_tracker_id },
    include: [
      { model: User, as: 'creator', attributes: userSummaryAttributes },
      { model: User, as: 'lastUpdater', attributes: userSummaryAttributes },
    ],
  });

  if (!complainant) {
    throw new ApiError(httpStatus.NOT_FOUND, 'GRM complainant not found for this tracker ID');
  }

  return complainant;
};

const createIssueRecord = async ({ complainantId, body, user }) =>
  GrmIssue.create({
    complainantId,
    title: body.title,
    description: body.description ?? null,
    attachments: body.attachments ?? null,
    resolution_note: body.resolution_note ?? null,
    status: 'open',
    createdBy: user.id,
    lastUpdatedBy: user.id,
  });

const fetchRelatedIssues = async (complainantId, excludeIssueId = null) => {
  const where = { complainantId };
  if (excludeIssueId) {
    where.id = { [Op.ne]: excludeIssueId };
  }

  return GrmIssue.findAll({
    where,
    attributes: relatedIssueAttributes,
    order: [['createdAt', 'DESC']],
  });
};

const formatIssueWithRelated = async (issue) => {
  const plain = issue.get ? issue.get({ plain: true }) : issue;
  if (!plain.complainantId) {
    return { ...plain, relatedIssues: [] };
  }

  const relatedIssues = await fetchRelatedIssues(plain.complainantId, plain.id);
  return { ...plain, relatedIssues };
};

const fetchIssueById = async (issueId) => {
  const issue = await GrmIssue.findByPk(issueId, { include: issueIncludes });
  if (!issue) {
    throw new ApiError(httpStatus.NOT_FOUND, 'GRM issue not found');
  }
  return formatIssueWithRelated(issue);
};

const fetchAllIssues = async (filter = {}, options = {}) => {
  const where = buildGrmIssueWhere(filter);
  const complainantWhere = buildComplainantWhere(filter);
  const hasComplainantFilter = Object.keys(complainantWhere).length > 0;
  const sortBy = options.sortBy || 'createdAt';
  const sortOrder = (options.sortOrder || 'desc').toUpperCase();

  const includes = [...issueIncludes];
  const complainantInclude = includes.find((inc) => inc.as === 'complainant');
  if (complainantInclude) {
    complainantInclude.where = hasComplainantFilter ? complainantWhere : undefined;
    complainantInclude.required = hasComplainantFilter;
  }

  const { docs, pages, total } = await GrmIssue.paginate({
    where,
    include: includes,
    page: options.page || 1,
    paginate: options.paginate || 25,
    order: [[sortBy, sortOrder]],
  });

  return {
    issues: docs,
    pagination: {
      limit: options.paginate || 25,
      page: options.page || 1,
      totalResults: total,
      totalPages: pages,
    },
  };
};

const registerIssueWithFirstComplaint = async (body, user) => {
  const issue_tracker_id = await generateUniqueTrackerId();

  const complainant = await GrmComplainant.create({
    issue_tracker_id,
    complainant_name: body.complainant_name,
    complainant_email: body.complainant_email ?? null,
    nidhh: body.nidhh ?? null,
    createdBy: user.id,
    lastUpdatedBy: user.id,
  });

  await createIssueRecord({
    complainantId: complainant.id,
    body,
    user,
  });

  return fetchComplainantByTrackerId(complainant.issue_tracker_id);
};

const createIssue = async (body, user) => {
  const trackerId = body.issue_tracker_id || body.tracker_id;
  if (!trackerId) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'issue_tracker_id (or tracker_id) is required');
  }
  const { issue_tracker_id, tracker_id, ...issueBody } = body;
  return addIssueToComplainant(trackerId, issueBody, user);
};

const addIssueToComplainant = async (trackerId, body, user) => {
  const complainant = await findComplainantByTrackerId(trackerId);
  const issue = await createIssueRecord({
    complainantId: complainant.id,
    body,
    user,
  });

  return {
    complainant,
    issue: await fetchIssueById(issue.id),
  };
};

const fetchComplainantByTrackerId = async (trackerId) => {
  const complainant = await findComplainantByTrackerId(trackerId);
  const issues = await GrmIssue.findAll({
    where: { complainantId: complainant.id },
    include: issueIncludes.filter((inc) => inc.as !== 'complainant'),
    order: [['createdAt', 'DESC']],
  });

  return formatIssueTrackerView(complainant, issues);
};

const updateComplainantByTrackerId = async (trackerId, updateBody, user) => {
  const complainant = await findComplainantByTrackerId(trackerId);
  const allowed = ['complainant_name', 'complainant_email', 'nidhh'];
  const fields = {};

  allowed.forEach((key) => {
    if (updateBody[key] !== undefined) {
      fields[key] = updateBody[key];
    }
  });

  if (!Object.keys(fields).length) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'No valid fields to update');
  }

  Object.assign(complainant, fields, { lastUpdatedBy: user.id });
  await complainant.save();

  return fetchComplainantByTrackerId(trackerId);
};

const updateIssueById = async (issueId, updateBody, user) => {
  const issue = await GrmIssue.findByPk(issueId);
  if (!issue) {
    throw new ApiError(httpStatus.NOT_FOUND, 'GRM issue not found');
  }

  const allowed = ['title', 'description', 'attachments', 'status', 'resolution_note'];
  const fields = {};
  allowed.forEach((key) => {
    if (updateBody[key] !== undefined) {
      fields[key] = updateBody[key];
    }
  });

  if (!Object.keys(fields).length) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'No valid fields to update');
  }

  if (fields.status && !GRM_STATUSES.includes(fields.status)) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid status');
  }

  // if (issue.createdBy === user.id) {
  //   throw new ApiError(httpStatus.BAD_REQUEST, 'You cannot update your own issue');
  // }

  Object.assign(issue, fields, { lastUpdatedBy: user.id });
  await issue.save();

  return fetchIssueById(issue.id); 
};

const deleteIssueById = async (issueId, user) => {
  const issue = await GrmIssue.findByPk(issueId);
  if (!issue) {
    throw new ApiError(httpStatus.NOT_FOUND, 'GRM issue not found'); 
  }

  if (issue.status === 'deleted') {
    return fetchIssueById(issue.id);
  }

  issue.status = 'deleted';
  issue.lastUpdatedBy = user.id;
  await issue.save();

  return fetchIssueById(issue.id);
};

const getStatuses = () => [...GRM_STATUSES];

const buildDateRangeWhere = (filter = {}) => {
  const where = {};
  const { startDate, endDate } = filter;

  if (startDate || endDate) {
    where.createdAt = {};
    if (startDate) {
      where.createdAt[Op.gte] = new Date(startDate);
    }
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      where.createdAt[Op.lte] = end;
    }
  }

  return where;
};

const getStatusCounts = async (filter = {}) => {
  const where = buildDateRangeWhere(filter);

  const rows = await GrmIssue.findAll({
    attributes: ['status', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
    where,
    group: ['status'],
    raw: true,
  });

  const counts = Object.fromEntries(GRM_STATUSES.map((status) => [status, 0]));
  let total = 0;

  rows.forEach((row) => {
    const count = parseInt(row.count, 10) || 0;
    if (GRM_STATUSES.includes(row.status)) {
      counts[row.status] = count;
    }
    total += count;
  });

  return {
    total,
    counts,
    byStatus: GRM_STATUSES.map((status) => ({ status, count: counts[status] })),
  };
};

module.exports = {
  fetchAllIssues,
  fetchIssueById,
  createIssue,
  registerIssueWithFirstComplaint,
  addIssueToComplainant,
  fetchComplainantByTrackerId,
  updateComplainantByTrackerId,
  updateIssueById,
  deleteIssueById,
  getStatuses,
  getStatusCounts,
  GRM_STATUSES,
};
