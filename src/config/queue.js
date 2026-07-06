const Queue = require('bull');
const config = require('./config');
const logger = require('./logger');

const beneficiaryUploadQueue = new Queue('beneficiary-upload', {
  redis: {
    host: config.redis.host || 'localhost',
    port: config.redis.port || 6379,
    password: config.redis.password,
  },
});

const paymentProcessingQueue = new Queue('payment-processing', {
  redis: {
    host: config.redis.host || 'localhost',
    port: config.redis.port || 6379,
    password: config.redis.password,
  },
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000,
    },
    removeOnComplete: false,
    removeOnFail: false,
  },
});

// Separate queue for bulk initiation so legacy workers on payment-processing
// don't pick up and fail unknown job types.
const tagUploadQueue = new Queue('tag-upload', {
  redis: {
    host: config.redis.host || 'localhost',
    port: config.redis.port || 6379,
    password: config.redis.password,
  },
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000,
    },
    removeOnComplete: false,
    removeOnFail: false,
  },
});

const paymentInitiationQueue = new Queue('payment-initiation', {
  redis: {
    host: config.redis.host || 'localhost',
    port: config.redis.port || 6379,
    password: config.redis.password,
  },
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 5000,
    },
    removeOnComplete: false,
    removeOnFail: false,
  },
});

// Job event listeners
beneficiaryUploadQueue.on('completed', (job, result) => {
  logger.info(`Job ${job.id} completed. Processed ${result.total} beneficiaries. Successful: ${result.successful}, Failed: ${result.failed}`);
});

beneficiaryUploadQueue.on('failed', (job, err) => {
  logger.error(`Job ${job.id} failed:`, err.message);
});

beneficiaryUploadQueue.on('progress', (job, progress) => {
  logger.info(`Job ${job.id} progress: ${progress}%`);
});

tagUploadQueue.on('completed', (job, result) => {
  const tag = job.data?.tag;
  const summary = result?.summary;
  logger.info(
    `Tag upload job ${job.id} completed tag=${tag} distinct=${summary?.cumulativeUniqueProcessed ?? 'n/a'}`
  );
});

tagUploadQueue.on('failed', (job, err) => {
  logger.error(`Tag upload job ${job?.id} failed:`, err?.message || err);
});

tagUploadQueue.on('progress', (job, progress) => {
  const pct = typeof progress === 'object' ? progress.percentage : progress;
  logger.info(`Tag upload job ${job.id} progress: ${pct}%`);
});

paymentProcessingQueue.on('completed', (job, result) => {
  const paymentId = result && Object.prototype.hasOwnProperty.call(result, 'id') ? result.id : undefined;
  const status = result && Object.prototype.hasOwnProperty.call(result, 'status') ? result.status : undefined;
  const summary = paymentId != null ? `Payment ID: ${paymentId}, Status: ${status}` : `Result: ${JSON.stringify(result)}`;
  logger.info(`Queue job ${job.id} (${job.name}) completed. ${summary}`);
});

paymentProcessingQueue.on('failed', (job, err) => {
  logger.error(`Payment job ${job.id} failed:`, err.message);
});

paymentInitiationQueue.on('completed', (job, result) => {
  logger.info(`Queue job ${job.id} (${job.name}) completed. Result: ${JSON.stringify(result)}`);
});

paymentInitiationQueue.on('failed', (job, err) => {
  logger.error(`Payment initiation job ${job?.id} (${job?.name}) failed.`);
  logger.error('Job data:', job?.data);
  logger.error('Failed reason:', job?.failedReason);
  logger.error('Error message:', err?.message);
  if (err?.stack) {
    logger.error('Error stack:', err.stack);
  } else {
    logger.error('Error object:', err);
  }
});

module.exports = {
  beneficiaryUploadQueue,
  tagUploadQueue,
  paymentProcessingQueue,
  paymentInitiationQueue,
};

