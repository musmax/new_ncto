const httpStatus = require('http-status');
const path = require('path');
const { unlinkSync } = require('fs');
const { tagUploadQueue } = require('../config/queue');
const { Relief } = require('../models/relief.model');
const { PaymentTag } = require('../models/paymentTag.model');
const ApiError = require('../utils/ApiError');
const logger = require('../config/logger');
const approvedPaymentBreakdownService = require('./approvedPaymentBreakdown.service');

const TAG_UPLOAD_JOB_NAME = 'upload-approved-for-payment';

const ALLOWED_MIMES = [
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
  'application/csv',
];

let paymentTagSchemaReady = false;

const ensurePaymentTagSchema = async () => {
  if (paymentTagSchemaReady) return;
  await PaymentTag.sync({ alter: true });
  paymentTagSchemaReady = true;
};

const normalizeTag = (value) => (value == null ? '' : String(value).trim());

const assertTagUploadJob = (job) => {
  if (!job) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Job not found');
  }
  if (job.name !== TAG_UPLOAD_JOB_NAME) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Tag upload job not found');
  }
};

const formatJob = async (job, paymentTagRecord = null) => {
  const state = job ? await job.getState() : paymentTagRecord?.status;
  let progress = null;
  let progressDetail = null;
  let result = null;
  let error = paymentTagRecord?.error || null;

  if (job) {
    progress = job.progress();
    const progressData = typeof progress === 'object' ? progress : { percentage: progress };
    progressDetail = typeof progress === 'object' ? progress : null;
    progress = progressData.percentage ?? progress;

    if (state === 'completed') {
      try {
        result = await job.finished();
      } catch (err) {
        logger.error('Error getting tag upload job result:', err);
      }
    } else if (state === 'failed') {
      error = job.failedReason || error;
    }
  }

  if (!result && paymentTagRecord?.summary) {
    result = {
      type: 'approved-for-payment',
      reliefId: paymentTagRecord.reliefId,
      tag: paymentTagRecord.tag,
      summary: paymentTagRecord.summary,
    };
  }

  return {
    paymentTagId: paymentTagRecord?.id,
    jobId: job?.id ?? paymentTagRecord?.jobId,
    tag: paymentTagRecord?.tag ?? job?.data?.tag,
    status: state || paymentTagRecord?.status,
    progress,
    progressDetail,
    result,
    error,
    reliefId: paymentTagRecord?.reliefId ?? job?.data?.reliefId,
    fileName: paymentTagRecord?.fileName ?? job?.data?.originalName,
    summary: paymentTagRecord?.summary,
    createdAt: paymentTagRecord?.createdAt ?? (job ? new Date(job.timestamp) : null),
    processedAt: job?.processedOn ? new Date(job.processedOn) : null,
    finishedAt: job?.finishedOn ? new Date(job.finishedOn) : paymentTagRecord?.updatedAt,
  };
};

const findPaymentTag = async (reliefId, tag) => {
  const rid = Number(reliefId);
  const tagNorm = normalizeTag(tag);

  if (!Number.isFinite(rid) || rid <= 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'reliefId is required');
  }
  if (!tagNorm) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'tag is required');
  }

  await ensurePaymentTagSchema();

  const record = await PaymentTag.findOne({ where: { reliefId: rid, tag: tagNorm } });
  if (!record) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Payment tag not found for this relief');
  }
  return record;
};

const uploadFile = async (file, userId, reliefId, tag) => {
  if (!file) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'File is required');
  }
  if (!reliefId) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'reliefId is required');
  }

  const normalizedTag = normalizeTag(tag);
  if (!normalizedTag) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'tag is required (e.g. worldbank-001)');
  }
  if (!ALLOWED_MIMES.includes(file.mimetype)) {
    try {
      if (file.path) unlinkSync(file.path);
    } catch (e) {
      logger.error('Error deleting invalid tag upload file:', e);
    }
    throw new ApiError(httpStatus.BAD_REQUEST, 'Only CSV or Excel files (.csv, .xlsx, .xls) are allowed');
  }

  const relief = await Relief.findByPk(Number(reliefId));
  if (!relief) {
    try {
      if (file.path) unlinkSync(file.path);
    } catch (e) {
      logger.error('Error deleting file after relief not found:', e);
    }
    throw new ApiError(httpStatus.NOT_FOUND, `Relief with ID ${reliefId} not found`);
  }

  await ensurePaymentTagSchema();

  const existing = await PaymentTag.findOne({
    where: { reliefId: Number(reliefId), tag: normalizedTag },
  });
  if (existing) {
    try {
      if (file.path) unlinkSync(file.path);
    } catch (e) {
      logger.error('Error deleting file after duplicate tag:', e);
    }
    throw new ApiError(
      httpStatus.CONFLICT,
      `Tag "${normalizedTag}" already exists for relief ${reliefId}. Use GET /tag-upload/status to monitor the existing upload.`
    );
  }

  let paymentTagRecord;
  try {
    paymentTagRecord = await PaymentTag.create({
      reliefId: Number(reliefId),
      tag: normalizedTag,
      userId,
      status: 'queued',
      fileName: file.originalname,
    });

    const job = await tagUploadQueue.add(
      TAG_UPLOAD_JOB_NAME,
      {
        localFilePath: path.resolve(file.path),
        reliefId: Number(reliefId),
        tag: normalizedTag,
        paymentTagId: paymentTagRecord.id,
        userId,
        fileType: file.mimetype,
        originalName: file.originalname,
        uploadedAt: new Date(),
      },
      {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: false,
        removeOnFail: false,
      }
    );

    await paymentTagRecord.update({ jobId: String(job.id) });

    logger.info(
      `[tag_upload] job ${job.id} queued reliefId=${reliefId} tag=${normalizedTag} paymentTagId=${paymentTagRecord.id}`
    );

    return {
      paymentTagId: paymentTagRecord.id,
      jobId: job.id,
      reliefId: Number(reliefId),
      tag: normalizedTag,
      fileName: file.originalname,
      status: 'queued',
    };
  } catch (error) {
    if (paymentTagRecord?.id) {
      await paymentTagRecord.destroy().catch(() => {});
    }
    try {
      if (file.path) unlinkSync(file.path);
    } catch (unlinkError) {
      logger.error('Error deleting file on tag upload error:', unlinkError);
    }
    throw error;
  }
};

const getBreakdown = (reliefId, tag) =>
  approvedPaymentBreakdownService.getTagPaymentBreakdown(reliefId, tag);

const listTags = async (reliefId) => {
  await ensurePaymentTagSchema();
  const rid = Number(reliefId);
  if (!Number.isFinite(rid) || rid <= 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'reliefId is required');
  }

  const records = await PaymentTag.findAll({
    where: { reliefId: rid },
    order: [['createdAt', 'DESC']],
    attributes: ['id', 'tag', 'status', 'jobId', 'fileName', 'createdAt', 'updatedAt'],
  });

  return {
    reliefId: rid,
    tags: records.map((r) => ({
      paymentTagId: r.id,
      tag: r.tag,
      status: r.status,
      jobId: r.jobId,
      fileName: r.fileName,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    })),
  };
};

/** Status by cohort tag (preferred over opaque Bull jobId). */
const getStatusByTag = async (reliefId, tag) => {
  const record = await findPaymentTag(reliefId, tag);
  let job = null;
  if (record.jobId) {
    job = await tagUploadQueue.getJob(record.jobId);
    if (job && job.name !== TAG_UPLOAD_JOB_NAME) job = null;
  }
  return formatJob(job, record);
};

const getJobStatus = async (jobId) => {
  const job = await tagUploadQueue.getJob(jobId);
  assertTagUploadJob(job);

  await ensurePaymentTagSchema();
  const record = await PaymentTag.findOne({ where: { jobId: String(jobId) } });

  return formatJob(job, record);
};

const getAllJobs = async (options = {}) => {
  const { status, page = 1, limit = 25, reliefId } = options;
  await ensurePaymentTagSchema();

  const where = {};
  if (reliefId) where.reliefId = Number(reliefId);
  if (status && ['queued', 'active', 'completed', 'failed'].includes(status)) {
    where.status = status;
  }

  const offset = (page - 1) * limit;
  const { rows, count } = await PaymentTag.findAndCountAll({
    where,
    order: [['createdAt', 'DESC']],
    limit,
    offset,
  });

  const jobs = await Promise.all(
    rows.map(async (record) => {
      let job = null;
      if (record.jobId) {
        job = await tagUploadQueue.getJob(record.jobId);
        if (job && job.name !== TAG_UPLOAD_JOB_NAME) job = null;
      }
      return formatJob(job, record);
    })
  );

  return {
    jobs,
    pagination: { page, limit, total: count },
  };
};

const retryJob = async (reliefId, { tag, jobId }) => {
  let record;
  let job;

  if (jobId) {
    job = await tagUploadQueue.getJob(jobId);
    assertTagUploadJob(job);
    await ensurePaymentTagSchema();
    record = await PaymentTag.findOne({ where: { jobId: String(jobId) } });
  } else {
    record = await findPaymentTag(reliefId, tag);
    if (!record.jobId) {
      throw new ApiError(httpStatus.BAD_REQUEST, 'No job linked to this tag');
    }
    job = await tagUploadQueue.getJob(record.jobId);
    assertTagUploadJob(job);
  }

  const state = await job.getState();
  if (state !== 'failed') {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Only failed jobs can be retried');
  }
  await job.retry();
  if (record) await record.update({ status: 'queued', error: null });
  return { jobId: job.id, tag: record?.tag, status: 'queued', message: 'Job queued for retry' };
};

const removeBullJob = async (job, { force = false } = {}) => {
  if (!job) return null;
  assertTagUploadJob(job);

  const state = await job.getState();
  if (state === 'active' && !force) {
    throw new ApiError(
      httpStatus.CONFLICT,
      'Tag upload job is currently running. Retry with force=true to cancel it.'
    );
  }
  if (state === 'active' && force) {
    await job.discard();
  }
  await job.remove();
  return { jobId: job.id, previousState: state };
};

const removePaymentTagRecord = async (record, { force = false } = {}) => {
  if (!record) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Payment tag not found for this relief');
  }

  let bullResult = null;
  if (record.jobId) {
    const job = await tagUploadQueue.getJob(record.jobId);
    if (job) {
      bullResult = await removeBullJob(job, { force });
    }
  }

  const snapshot = {
    paymentTagId: record.id,
    jobId: bullResult?.jobId ?? record.jobId,
    tag: record.tag,
    reliefId: record.reliefId,
    status: record.status,
    previousBullState: bullResult?.previousState ?? null,
  };

  await record.destroy();
  return snapshot;
};

const deleteJob = async (reliefId, { tag, jobId, force = false }) => {
  await ensurePaymentTagSchema();

  let record;
  if (jobId) {
    record = await PaymentTag.findOne({ where: { jobId: String(jobId) } });
    if (!record && reliefId && tag) {
      record = await PaymentTag.findOne({
        where: { reliefId: Number(reliefId), tag: normalizeTag(tag) },
      });
    }
    if (!record) {
      const job = await tagUploadQueue.getJob(jobId);
      if (job) await removeBullJob(job, { force });
      return {
        jobId,
        tag: tag ? normalizeTag(tag) : job?.data?.tag,
        message: 'Tag upload job removed from queue',
      };
    }
  } else {
    record = await findPaymentTag(reliefId, tag);
  }

  const removed = await removePaymentTagRecord(record, { force });
  return {
    ...removed,
    message: 'Tag upload job removed',
  };
};

/** Clear by reliefId + tag (no Bull jobId required). Frees the tag for a new upload. */
const deleteTag = async (reliefId, tag, { force = false } = {}) => {
  const record = await findPaymentTag(reliefId, tag);
  const removed = await removePaymentTagRecord(record, { force });
  return {
    ...removed,
    message: 'Tag upload cleared; you can upload again with the same tag',
  };
};

const DEFAULT_CLEAR_STATUSES = ['queued', 'failed', 'completed'];

const parseStatuses = (status) => {
  if (!status) return DEFAULT_CLEAR_STATUSES;
  const parts = String(status)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const allowed = new Set(['queued', 'active', 'completed', 'failed']);
  const invalid = parts.filter((s) => !allowed.has(s));
  if (invalid.length) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `Invalid status value(s): ${invalid.join(', ')}. Use queued, active, completed, failed`
    );
  }
  return parts.length ? parts : DEFAULT_CLEAR_STATUSES;
};

/** Bulk-clear tag upload jobs for a relief (registry + Bull queue). */
const clearJobs = async ({ reliefId, status, force = false } = {}) => {
  const rid = Number(reliefId);
  if (!Number.isFinite(rid) || rid <= 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'reliefId is required');
  }

  await ensurePaymentTagSchema();

  const statuses = parseStatuses(status);
  const records = await PaymentTag.findAll({
    where: { reliefId: rid, status: statuses },
    order: [['createdAt', 'ASC']],
  });

  const removed = [];
  const skipped = [];

  for (const record of records) {
    try {
      removed.push(await removePaymentTagRecord(record, { force }));
    } catch (err) {
      skipped.push({
        paymentTagId: record.id,
        tag: record.tag,
        status: record.status,
        reason: err.message,
      });
    }
  }

  return {
    reliefId: rid,
    statuses,
    force: Boolean(force),
    removedCount: removed.length,
    skippedCount: skipped.length,
    removed,
    skipped,
    message:
      removed.length > 0
        ? `Cleared ${removed.length} tag upload job(s)`
        : 'No matching tag upload jobs to clear',
  };
};

module.exports = {
  uploadFile,
  getBreakdown,
  listTags,
  getStatusByTag,
  getJobStatus,
  getAllJobs,
  retryJob,
  deleteJob,
  deleteTag,
  clearJobs,
  ensurePaymentTagSchema,
  TAG_UPLOAD_JOB_NAME,
};
