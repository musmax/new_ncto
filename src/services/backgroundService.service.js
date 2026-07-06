const httpStatus = require('http-status');
const { beneficiaryUploadQueue } = require('../config/queue');
const { uploads } = require('../config/cloudinary');
const { Media } = require('../models/media.model');
const ApiError = require('../utils/ApiError');
const { unlinkSync } = require('fs');
const logger = require('../config/logger');

/**
 * Upload Excel file and queue background job
 * @param {Object} file - Multer file object
 * @param {number} userId - User ID who uploaded the file
 * @param {number} reliefId - Relief ID to link beneficiaries to
 * @param {boolean} hasBeenVerified - Whether all beneficiaries should be marked as verified
 * @returns {Promise<Object>}
 */
const uploadBeneficiaryFile = async (file, userId, reliefId, hasBeenVerified = false) => {
  if (!file) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Excel file is required');
  }

  // Validate file type
  const allowedMimes = [
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
    'application/vnd.ms-excel', // .xls
    'text/csv', // .csv
  ];

  if (!allowedMimes.includes(file.mimetype)) {
    // Delete local file if invalid
    try {
      unlinkSync(file.path);
    } catch (error) {
      logger.error('Error deleting invalid file:', error);
    }
    throw new ApiError(httpStatus.BAD_REQUEST, 'Only Excel files (.xlsx, .xls) are allowed');
  }

  try {
    // Upload to Cloudinary first (for backup/audit)
    logger.info('Uploading file to Cloudinary...');
    const { url, publicId } = await uploads(file.path);
    logger.info('File uploaded to Cloudinary successfully');

    // Save file metadata to database
    const media = await Media.create({
      url,
      publicId,
      type: file.mimetype,
      userId,
    });

    // Delete local file after Cloudinary upload
    try {
      unlinkSync(file.path);
      logger.info('Deleted local file after Cloudinary upload');
    } catch (error) {
      logger.error('Error deleting local file:', error);
    }

    // Create background job with Cloudinary URL
    const job = await beneficiaryUploadQueue.add(
      'upload-beneficiaries',
      {
        cloudinaryUrl: url,
        cloudinaryPublicId: publicId,
        mediaId: media.id,
        userId,
        reliefId: Number(reliefId),
        hasBeenVerified: Boolean(hasBeenVerified),
        fileType: file.mimetype,
        uploadedAt: new Date(),
      },
      {
        attempts: 3, // Retry up to 3 times
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
        removeOnComplete: false, // Keep completed jobs for audit
        removeOnFail: false,
      }
    );

    logger.info(`Background job created with ID: ${job.id}`);

    return {
      jobId: job.id,
      mediaId: media.id,
      fileUrl: url,
      status: 'queued',
    };
  } catch (error) {
    // Clean up local file on error
    try {
      if (file.path && require('fs').existsSync(file.path)) {
        unlinkSync(file.path);
      }
    } catch (unlinkError) {
      logger.error('Error deleting file on error:', unlinkError);
    }
    throw error;
  }
};

/**
 * Get job status
 * @param {string} jobId - Job ID
 * @returns {Promise<Object>}
 */
const getJobStatus = async (jobId) => {
  const job = await beneficiaryUploadQueue.getJob(jobId);

  if (!job) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Job not found');
  }

  const state = await job.getState();
  const progress = job.progress();
  const progressData = typeof progress === 'object' ? progress : { percentage: progress };

  let result = null;
  let error = null;

  if (state === 'completed') {
    try {
      result = await job.finished();
    } catch (err) {
      logger.error('Error getting job result:', err);
    }
  } else if (state === 'failed') {
    error = job.failedReason;
  }

  return {
    jobId: job.id,
    status: state,
    progress: progressData.percentage || progress,
    result,
    error,
    createdAt: new Date(job.timestamp),
    processedAt: job.processedOn ? new Date(job.processedOn) : null,
    finishedAt: job.finishedOn ? new Date(job.finishedOn) : null,
    failedAt: job.failedReason ? new Date(job.failedReason) : null,
  };
};

/**
 * Get all jobs (with pagination)
 * @param {Object} filter - Filter options
 * @param {Object} options - Pagination options
 * @returns {Promise<Object>}
 */
const getAllJobs = async (filter = {}, options = {}) => {
  const { status, page = 1, limit = 25 } = options;
  const start = (page - 1) * limit;
  const end = start + limit - 1;

  let jobs = [];

  if (status) {
    // Get jobs by status
    if (status === 'completed') {
      jobs = await beneficiaryUploadQueue.getCompleted(start, end);
    } else if (status === 'failed') {
      jobs = await beneficiaryUploadQueue.getFailed(start, end);
    } else if (status === 'active') {
      jobs = await beneficiaryUploadQueue.getActive();
    } else if (status === 'waiting') {
      jobs = await beneficiaryUploadQueue.getWaiting(start, end);
    } else if (status === 'delayed') {
      jobs = await beneficiaryUploadQueue.getDelayed(start, end);
    }
  } else {
    // Get all jobs (mixed)
    const [completed, failed, active, waiting, delayed] = await Promise.all([
      beneficiaryUploadQueue.getCompleted(0, limit - 1),
      beneficiaryUploadQueue.getFailed(0, limit - 1),
      beneficiaryUploadQueue.getActive(),
      beneficiaryUploadQueue.getWaiting(0, limit - 1),
      beneficiaryUploadQueue.getDelayed(0, limit - 1),
    ]);
    jobs = [...active, ...waiting, ...delayed, ...completed, ...failed].slice(0, limit);
  }

  // Format jobs
  const formattedJobs = await Promise.all(
    jobs.map(async (job) => {
      const state = await job.getState();
      const progress = job.progress();
      const progressData = typeof progress === 'object' ? progress : { percentage: progress };

      let result = null;
      let error = null;

      if (state === 'completed') {
        try {
          result = await job.finished();
        } catch (err) {
          // Ignore errors
        }
      } else if (state === 'failed') {
        error = job.failedReason;
      }

      return {
        jobId: job.id,
        status: state,
        progress: progressData.percentage || progress,
        result,
        error,
        createdAt: new Date(job.timestamp),
        processedAt: job.processedOn ? new Date(job.processedOn) : null,
        finishedAt: job.finishedOn ? new Date(job.finishedOn) : null,
      };
    })
  );

  return {
    jobs: formattedJobs,
    pagination: {
      page,
      limit,
      total: formattedJobs.length,
    },
  };
};

/**
 * Retry failed job
 * @param {string} jobId - Job ID
 * @returns {Promise<Object>}
 */
const retryJob = async (jobId) => {
  const job = await beneficiaryUploadQueue.getJob(jobId);

  if (!job) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Job not found');
  }

  const state = await job.getState();
  if (state !== 'failed') {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Only failed jobs can be retried');
  }

  await job.retry();

  return {
    jobId: job.id,
    status: 'queued',
    message: 'Job queued for retry',
  };
};

/**
 * Delete job
 * @param {string} jobId - Job ID
 * @returns {Promise<Object>}
 */
const deleteJob = async (jobId) => {
  const job = await beneficiaryUploadQueue.getJob(jobId);

  if (!job) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Job not found');
  }

  await job.remove();

  return {
    jobId: job.id,
    message: 'Job deleted successfully',
  };
};

module.exports = {
  uploadBeneficiaryFile,
  getJobStatus,
  getAllJobs,
  retryJob,
  deleteJob,
};

