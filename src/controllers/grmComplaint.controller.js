const httpStatus = require('http-status');
const catchAsync = require('../utils/catchAsync');
const pick = require('../utils/pick');
const { grmIssueService } = require('../services');

const fetchAllComplaints = catchAsync(async (req, res) => {
  const filter = pick(req.query, [
    'title',
    'status',
    'startDate',
    'endDate',
    'issueTrackerId',
    'complainantName',
    'nidhh',
  ]);
  const options = pick(req.query, ['page', 'paginate', 'sortBy', 'sortOrder']);
  const data = await grmIssueService.fetchAllIssues(filter, options);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'GRM complaints fetched successfully',
    data: {
      complaints: data.issues,
      pagination: data.pagination,
    },
  });
});

const fetchComplaintById = catchAsync(async (req, res) => {
  const complaint = await grmIssueService.fetchIssueById(req.params.complaintId);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'GRM complaint fetched successfully',
    data: complaint,
  });
});

const createComplaint = catchAsync(async (req, res) => {
  const data = await grmIssueService.createIssue(req.body, req.user);
  res.status(httpStatus.CREATED).send({
    success: true,
    message: 'GRM complaint created successfully',
    data,
  });
});

const updateComplaintById = catchAsync(async (req, res) => {
  const complaint = await grmIssueService.updateIssueById(req.params.complaintId, req.body, req.user);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'GRM complaint updated successfully',
    data: complaint,
  });
});

const deleteComplaintById = catchAsync(async (req, res) => {
  const complaint = await grmIssueService.deleteIssueById(req.params.complaintId, req.user);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'GRM complaint deleted successfully',
    data: complaint,
  });
});

const getStatuses = catchAsync(async (req, res) => {
  const statuses = grmIssueService.getStatuses();
  res.status(httpStatus.OK).send({
    success: true,
    message: 'GRM complaint statuses retrieved successfully',
    data: { statuses },
  });
});

const getStatusCounts = catchAsync(async (req, res) => {
  const filter = pick(req.query, ['startDate', 'endDate']);
  const data = await grmIssueService.getStatusCounts(filter);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'GRM complaint status counts retrieved successfully',
    data,
  });
});

module.exports = {
  fetchAllComplaints,
  fetchComplaintById,
  createComplaint,
  updateComplaintById,
  deleteComplaintById,
  getStatuses,
  getStatusCounts,
};
