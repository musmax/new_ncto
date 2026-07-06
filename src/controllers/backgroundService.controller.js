const httpStatus = require('http-status');
const catchAsync = require('../utils/catchAsync');
const { backgroundService } = require('../services');
const pick = require('../utils/pick');

const uploadBeneficiaryFile = catchAsync(async (req, res) => {
  const hasBeenVerified = req.body.hasBeenVerified === 'true' || req.body.hasBeenVerified === true;
  const reliefId = req.body.reliefId;
  const result = await backgroundService.uploadBeneficiaryFile(req.file, req.user.id, reliefId, hasBeenVerified);
  res.status(httpStatus.ACCEPTED).send({
    success: true,
    message: 'File uploaded successfully. Processing started in background.',
    data: result,
  });
});

const getJobStatus = catchAsync(async (req, res) => {
  const jobStatus = await backgroundService.getJobStatus(req.params.jobId);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Job status retrieved successfully',
    data: jobStatus,
  });
});

const getAllJobs = catchAsync(async (req, res) => {
  const filter = pick(req.query, ['status']);
  const options = pick(req.query, ['page', 'limit']);
  const jobs = await backgroundService.getAllJobs(filter, options);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Jobs retrieved successfully',
    data: jobs,
  });
});

const retryJob = catchAsync(async (req, res) => {
  const result = await backgroundService.retryJob(req.params.jobId);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Job queued for retry',
    data: result,
  });
});

const deleteJob = catchAsync(async (req, res) => {
  const result = await backgroundService.deleteJob(req.params.jobId);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Job deleted successfully',
    data: result,
  });
});

module.exports = {
  uploadBeneficiaryFile,
  getJobStatus,
  getAllJobs,
  retryJob,
  deleteJob,
};

