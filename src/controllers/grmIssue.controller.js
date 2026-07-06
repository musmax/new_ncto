const httpStatus = require('http-status');
const catchAsync = require('../utils/catchAsync');
const { grmIssueService } = require('../services');

const createIssue = catchAsync(async (req, res) => {
  const data = await grmIssueService.registerIssueWithFirstComplaint(req.body, req.user);
  res.status(httpStatus.CREATED).send({
    success: true,
    message: 'GRM issue and first complaint created successfully',
    data,
  });
});

const fetchIssueByTrackerId = catchAsync(async (req, res) => {
  const data = await grmIssueService.fetchComplainantByTrackerId(req.params.trackerId);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'GRM issue retrieved successfully',
    data,
  });
});

const updateIssueByTrackerId = catchAsync(async (req, res) => {
  const data = await grmIssueService.updateComplainantByTrackerId(
    req.params.trackerId,
    req.body,
    req.user
  );
  res.status(httpStatus.OK).send({
    success: true,
    message: 'GRM issue updated successfully',
    data,
  });
});

module.exports = {
  createIssue,
  fetchIssueByTrackerId,
  updateIssueByTrackerId,
};
