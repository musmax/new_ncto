const httpStatus = require('http-status');
const catchAsync = require('../utils/catchAsync');
const { tagUploadService } = require('../services');
const pick = require('../utils/pick');

const upload = catchAsync(async (req, res) => {
  const { reliefId, tag } = req.body;
  const result = await tagUploadService.uploadFile(req.file, req.user.id, reliefId, tag);
  res.status(httpStatus.ACCEPTED).send({
    success: true,
    message: 'Tag upload file queued for processing.',
    data: result,
  });
});

const getBreakdown = catchAsync(async (req, res) => {
  const { reliefId, tag } = req.query;
  const data = await tagUploadService.getBreakdown(reliefId, tag);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Tag upload breakdown retrieved successfully',
    data,
  });
});

const listTags = catchAsync(async (req, res) => {
  const data = await tagUploadService.listTags(req.query.reliefId);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Tags retrieved successfully',
    data,
  });
});

const getStatus = catchAsync(async (req, res) => {
  const { reliefId, tag } = req.query;
  const data = await tagUploadService.getStatusByTag(reliefId, tag);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Tag upload status retrieved successfully',
    data,
  });
});

const getJobStatus = catchAsync(async (req, res) => {
  const data = await tagUploadService.getJobStatus(req.params.jobId);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Job status retrieved successfully',
    data,
  });
});

const getAllJobs = catchAsync(async (req, res) => {
  const options = pick(req.query, ['status', 'page', 'limit', 'reliefId']);
  const data = await tagUploadService.getAllJobs(options);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Jobs retrieved successfully',
    data,
  });
});

const retryJob = catchAsync(async (req, res) => {
  const { reliefId, tag } = req.query;
  const data = await tagUploadService.retryJob(reliefId, {
    tag,
    jobId: req.params.jobId,
  });
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Job queued for retry',
    data,
  });
});

const deleteJob = catchAsync(async (req, res) => {
  const { reliefId, tag, force } = req.query;
  const data = await tagUploadService.deleteJob(reliefId, {
    tag,
    jobId: req.params.jobId,
    force: force === true || force === 'true',
  });
  res.status(httpStatus.OK).send({
    success: true,
    message: data.message || 'Tag upload job removed',
    data,
  });
});

const deleteTag = catchAsync(async (req, res) => {
  const { reliefId, tag, force } = req.query;
  const data = await tagUploadService.deleteTag(reliefId, tag, {
    force: force === true || force === 'true',
  });
  res.status(httpStatus.OK).send({
    success: true,
    message: data.message,
    data,
  });
});

const clearJobs = catchAsync(async (req, res) => {
  const { reliefId, status, force } = req.query;
  const data = await tagUploadService.clearJobs({
    reliefId,
    status,
    force: force === true || force === 'true',
  });
  res.status(httpStatus.OK).send({
    success: true,
    message: data.message,
    data,
  });
});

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
