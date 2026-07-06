const httpStatus = require('http-status');
const userService = require('./user.service');
const { Payment } = require('../models/payment.model');
const { Relief } = require('../models/relief.model');
const { Beneficiary } = require('../models/beneficiary.model');
const { ReliefPaymentScheduler } = require('../models/reliefPaymentScheduler.model');
const { sequelize } = require('../config/database');
const ApiError = require('../utils/ApiError');
const { paymentProcessingQueue, paymentInitiationQueue } = require('../config/queue');
const paymentGatewayService = require('./paymentGateway.service');
const remitaService = require('./remita.service');
const bulkPaymentBuilderService = require('./bulkPaymentBuilder.service');
const { Organisation } = require('../models/organisation.model');
const logger = require('../config/logger');
const { Op } = require('sequelize');
const { PaymentApproval } = require('../models/payment_approval.model');
const { Role } = require('../models/role.model');
const { User } = require('../models/user.model');
const { buildWhereCondition } = require('../utils/FilterSort');
const { BeneficiaryPaymentSummary } = require('../models/beneficiaryPaymentSummary.model');
const { State } = require('../models/state.model');
const { NewPayment } = require('../models/new_payment.model');
const { BeneficiaryIntervention } = require('../models/beneficiaryIntervention.model');
const { RealBeneficiary } = require('../models/real_beneficiary.model');
const { RealReliefRequestPayment } = require('../models/realReliefRequestPayment.model');
const csvPendingPaymentService = require('./csvPendingPayment.service');
const dbPendingPaymentService = require('./dbPendingPayment.service');
const { applyPaymentRoundToWhere } = require('../utils/interventionPaymentCycle');
const { resolvePaymentChunkSize } = require('../constants/paymentInitiation');

/**
 * Generate idempotency key for payment
 * @param {number} reliefId - Relief ID
 * @param {number} beneficiaryId - Beneficiary ID
 * @param {number} schedulerId - Payment scheduler ID
 * @returns {string} Idempotency key
 */
const generateIdempotencyKey = (reliefId, beneficiaryId, schedulerId) => {
  const timestamp = Date.now();
  return `${reliefId}:${beneficiaryId}:${schedulerId}:${timestamp}`;
};

/**
 * Check if payment already exists (idempotency check)
 * @param {string} idempotencyKey - Idempotency key
 * @returns {Promise<Object|null>} Existing payment or null
 */
const checkIdempotency = async (idempotencyKey) => {
  const existing = await Payment.findOne({
    where: { idempotencyKey },
  });
  return existing;
};

const mapRemitaStatusToLocalPaymentStatus = (s) => {
  const status = (s || '').toUpperCase();
  if (status === 'SUCCESS' || status === 'COMPLETED') return 'success';
  if (status === 'FAILED' || status === 'REJECTED') return 'failed';
  if (status === 'INITIATED') return 'processing';
  return null;
};

/**
 * Pull Remita bulk detail for the given NewPayment rows and update local status when it changed.
 * Does not run on GET /payments by default anymore — use syncReliefPaymentsRemitaBatch for explicit sync.
 *
 * @param {Array} docs - Sequelize instances or plain objects with id, batchRef, paymentIdentifier, status, processedAt
 * @param {{ reconcileFailed?: boolean }} options - When true, also re-check rows already marked failed (e.g. after Remita fixes)
 * @returns {Promise<{ rowsMarkedSuccess: number, rowsMarkedFailed: number, batchRefsProcessed: number }>}
 */
const syncNewPaymentDocsWithRemita = async (docs, options = {}) => {
  const { reconcileFailed = false } = options;
  const inFlightDocs = (docs || []).filter((p) => {
    if (!p?.batchRef || !p?.paymentIdentifier) return false;
    if (p.status === 'success') return false;
    if (p.status === 'failed' && !reconcileFailed) return false;
    return true;
  });
  if (inFlightDocs.length === 0) {
    return { rowsMarkedSuccess: 0, rowsMarkedFailed: 0, batchRefsProcessed: 0 };
  }
  const batchRefs = Array.from(new Set(inFlightDocs.map((p) => p.batchRef)));
  const now = new Date();
  let rowsMarkedSuccess = 0;
  let rowsMarkedFailed = 0;

  for (const batchRef of batchRefs) {
    let remitaTransactions = [];
    try {
      remitaTransactions = await remitaService.getAllBulkTransactionDetails(batchRef);
    } catch (error) {
      logger.error(`Remita status sync failed for batchRef ${batchRef}:`, error?.response?.data || error.message);
      continue;
    }

    const remitaByIdentifier = new Map();
    for (const txn of remitaTransactions) {
      const pid = txn?.paymentIdentifier ?? txn?.transactionRef ?? txn?.transactionIdentifier;
      if (!pid) continue;
      remitaByIdentifier.set(String(pid), txn);
    }

    const batchDocs = inFlightDocs.filter((p) => p.batchRef === batchRef);
    const successIds = [];
    const failedIds = [];

    for (const payment of batchDocs) {
      const remote = remitaByIdentifier.get(String(payment.paymentIdentifier));
      if (!remote) continue;

      const nextStatus = mapRemitaStatusToLocalPaymentStatus(remote.status);
      if (!nextStatus) continue;
      if (nextStatus === payment.status) continue;

      if (nextStatus === 'success') successIds.push(payment.id);
      if (nextStatus === 'failed') failedIds.push(payment.id);

      if (typeof payment.set === 'function') {
        payment.set('status', nextStatus);
        payment.set('processedAt', payment.processedAt || now);
      } else {
        payment.status = nextStatus;
        payment.processedAt = payment.processedAt || now;
      }
    }

    if (successIds.length > 0) {
      await NewPayment.update({ status: 'success', processedAt: now }, { where: { id: { [Op.in]: successIds } } });
      rowsMarkedSuccess += successIds.length;
    }
    if (failedIds.length > 0) {
      await NewPayment.update({ status: 'failed', processedAt: now }, { where: { id: { [Op.in]: failedIds } } });
      rowsMarkedFailed += failedIds.length;
    }
  }

  return { rowsMarkedSuccess, rowsMarkedFailed, batchRefsProcessed: batchRefs.length };
};

/**
 * Explicit Remita sync for one batch on a relief (call from UI when drilling into a batch).
 * @param {number|string} reliefId
 * @param {string} batchRef
 * @param {{ reconcileFailed?: boolean }} options
 */
const syncReliefPaymentsRemitaBatch = async (reliefId, batchRef, options = {}) => {
  const rid = Number(reliefId);
  if (!Number.isFinite(rid)) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid reliefId');
  }
  const ref = (batchRef || '').trim();
  if (!ref) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'batchRef is required');
  }

  const relief = await Relief.findByPk(rid);
  if (!relief) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Relief not found');
  }

  const docs = await NewPayment.findAll({
    where: { reliefId: rid, batchRef: ref },
    attributes: ['id', 'batchRef', 'paymentIdentifier', 'status', 'processedAt'],
  });

  if (!docs.length) {
    return {
      reliefId: rid,
      batchRef: ref,
      candidates: 0,
      reconcileFailed: !!options.reconcileFailed,
      rowsMarkedSuccess: 0,
      rowsMarkedFailed: 0,
      batchRefsProcessed: 0,
    };
  }

  const stats = await syncNewPaymentDocsWithRemita(docs, options);
  return {
    reliefId: rid,
    batchRef: ref,
    candidates: docs.length,
    reconcileFailed: !!options.reconcileFailed,
    ...stats,
  };
};

/**
 * Initiate payment for a relief scheduler
 * Creates payment records and queues background jobs
 * @param {number} reliefId - Relief ID
 * @param {number} schedulerId - Payment scheduler ID
 * @param {number} userId - User ID initiating payment
 * @returns {Promise<Object>} Payment initiation result
 */
const initiateReliefPayment = async (reliefId, schedulerId, userId, options = {}) => {
  const logCtx = () => ({ reliefId, schedulerId, userId });
  logger.info(`[initiateReliefPayment] service_start ${JSON.stringify(logCtx())}`);

  // Validate relief
  const relief = await Relief.findByPk(reliefId);
  if (!relief) {
    logger.warn(`[initiateReliefPayment] relief not found ${JSON.stringify(logCtx())}`);
    throw new ApiError(httpStatus.NOT_FOUND, 'Relief not found');
  }
  logger.info(
    `[initiateReliefPayment] relief_ok id=${relief.id} status=${relief.status} title=${relief.title || 'n/a'}`
  );

  // Validate scheduler
  const scheduler = await ReliefPaymentScheduler.findByPk(schedulerId);
  if (!scheduler) {
    logger.warn(`[initiateReliefPayment] scheduler not found ${JSON.stringify(logCtx())}`);
    throw new ApiError(httpStatus.NOT_FOUND, 'Payment scheduler not found');
  }
  logger.info(
    `[initiateReliefPayment] scheduler_ok id=${scheduler.id} status=${scheduler.status} payment_cycle=${scheduler.payment_cycle} paymentApprovalId=${scheduler.paymentApprovalId} reliefIdOnScheduler=${scheduler.reliefId ?? 'null'}`
  );

  if (scheduler.reliefId != null && Number(scheduler.reliefId) !== Number(reliefId)) {
    logger.warn(
      `[initiateReliefPayment] scheduler relief mismatch ${JSON.stringify({ ...logCtx(), schedulerReliefId: scheduler.reliefId })}`
    );
    throw new ApiError(httpStatus.BAD_REQUEST, 'Payment scheduler does not belong to this relief');
  }

  if (scheduler.status !== 'approved') {
    logger.warn(
      `[initiateReliefPayment] scheduler not approved ${JSON.stringify({ ...logCtx(), schedulerStatus: scheduler.status })}`
    );
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `Payment scheduler must be approved before initiating payments. Current status: ${scheduler.status}`
    );
  }

  if (scheduler.hasPaymentInitialised) {
    logger.warn(
      `[initiateReliefPayment] scheduler already has payments initialised ${JSON.stringify(logCtx())}`
    );
    throw new ApiError(httpStatus.BAD_REQUEST, 'Payments already initialised for this scheduler');
  }

  // Validate approval (and relief linkage if scheduler.reliefId was null)
  const approval = await PaymentApproval.findByPk(scheduler.paymentApprovalId);
  if (!approval) {
    logger.warn(
      `[initiateReliefPayment] payment approval missing paymentApprovalId=${scheduler.paymentApprovalId}`
    );
    throw new ApiError(httpStatus.NOT_FOUND, 'Payment approval not found');
  }
  logger.info(
    `[initiateReliefPayment] approval_ok id=${approval.id} reliefId=${approval.reliefId} stateId=${approval.stateId ?? 'n/a'} payment_cycle=${approval.payment_cycle}`
  );

  if (scheduler.reliefId == null && approval.reliefId != null && Number(approval.reliefId) !== Number(reliefId)) {
    logger.warn(
      `[initiateReliefPayment] approval relief mismatch ${JSON.stringify({ ...logCtx(), approvalReliefId: approval.reliefId })}`
    );
    throw new ApiError(httpStatus.BAD_REQUEST, 'Payment scheduler does not belong to this relief');
  }

  // Count beneficiaries on approval (real_relief_request_payments only) and existing NewPayment rows (resume-safe)
  const [totalRequested, existingCount] = await Promise.all([
    RealReliefRequestPayment.count({ where: { paymentApprovalId: scheduler.paymentApprovalId } }),
    NewPayment.count({
      where: { reliefId, schedulerId, payment_cycle: scheduler.payment_cycle },
    }),
  ]);

  logger.info(
    `[initiateReliefPayment] counts totalRequested=${totalRequested} existingNewPayments=${existingCount} paymentApprovalId=${scheduler.paymentApprovalId}`
  );

  if (!totalRequested || totalRequested <= 0) {
    logger.warn(`[initiateReliefPayment] no beneficiaries on approval ${JSON.stringify(logCtx())}`);
    throw new ApiError(httpStatus.BAD_REQUEST, 'No beneficiaries found in this payment scheduler');
  }

  if (existingCount >= totalRequested) {
    logger.warn(
      `[initiateReliefPayment] already fully initiated ${JSON.stringify({ ...logCtx(), existingCount, totalRequested })}`
    );
    throw new ApiError(
      httpStatus.CONFLICT,
      `Payments already initiated for this scheduler. Existing: ${existingCount} of ${totalRequested}.`
    );
  }

  const chunkSize = resolvePaymentChunkSize(options.chunkSize);
  const jobId = `initiate-relief-payments:${schedulerId}:cycle:${scheduler.payment_cycle}`;

  // If a job with this id already exists, Bull will not enqueue a new one.
  // This can happen when a previous run failed before creating NewPayment rows.
  // In that case, retry or replace the failed job so initiation can proceed.
  const existingJob = await paymentInitiationQueue.getJob(jobId);
  if (existingJob) {
    const state = String(await existingJob.getState()).toLowerCase();
    logger.info(`[initiateReliefPayment] existing_bull_job jobId=${jobId} state=${state} bullId=${existingJob.id}`);
    if (state === 'failed') {
      try {
        await existingJob.update({ ...existingJob.data, chunkSize });
        await existingJob.retry();
        logger.info(`[initiateReliefPayment] retried failed job jobId=${jobId}`);
      } catch (e) {
        logger.warn(
          `[initiateReliefPayment] retry failed, removing job jobId=${jobId} err=${e.message}`
        );
        await existingJob.remove();
      }
    } 
    else if (state === 'completed' && Number(existingCount) < Number(totalRequested)) {
      // Bull never re-executes a completed job. A prior run can leave Redis "completed" while DB still
      // has fewer NewPayment rows (e.g. flag reset via mismatch tool). Remove so we can add a fresh job.
      try {
        await existingJob.remove();
        logger.info(
          `[initiateReliefPayment] removed_completed_job_for_resume jobId=${jobId} existingCount=${existingCount} totalRequested=${totalRequested}`
        );
      } catch (e) {
        logger.warn(`[initiateReliefPayment] remove completed job failed jobId=${jobId} err=${e.message}`);
      }
    }
  }

  // Safety pass: never leave a completed job when work remains (covers deploy gaps / Bull quirks).
  const staleCompleted = await paymentInitiationQueue.getJob(jobId);
  if (staleCompleted && Number(existingCount) < Number(totalRequested)) {
    const st = String(await staleCompleted.getState()).toLowerCase();
    if (st === 'completed') {
      try {
        await staleCompleted.remove();
        logger.info(`[initiateReliefPayment] removed_completed_job_safety_pass jobId=${jobId}`);
      } catch (e) {
        logger.warn(`[initiateReliefPayment] safety_pass remove failed jobId=${jobId} err=${e.message}`);
      }
    }
  }

  let job = await paymentInitiationQueue.getJob(jobId);
  if (!job) {
    job = await paymentInitiationQueue.add(
      'initiate-relief-payments',
      {
        reliefId,
        schedulerId,
        userId,
        chunkSize,
      },
      {
        jobId,
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: false,
        removeOnFail: false,
      }
    );
    logger.info(
      `[initiateReliefPayment] enqueued_new_job jobId=${jobId} bullJobId=${job.id} chunkSize=${chunkSize}`
    );
  } else {
    logger.info(
      `[initiateReliefPayment] reusing_existing_job jobId=${jobId} bullJobId=${job.id}`
    );
  }

  const jobState = await job.getState().catch((e) => {
    logger.warn(`[initiateReliefPayment] getState failed jobId=${jobId} err=${e.message}`);
    return null;
  });

  // Frontend uses this to disable "Initiate" immediately; worker clears it on final job failure.
  scheduler.hasPaymentInitialised = true;
  await scheduler.save();
  logger.info(`[initiateReliefPayment] scheduler hasPaymentInitialised=true schedulerId=${schedulerId}`);

  logger.info(
    `[initiateReliefPayment] response queued jobId=${jobId} bullJobId=${job.id} state=${jobState} remaining=${Math.max(0, totalRequested - existingCount)}`
  );

  return {
    reliefId: relief.id,
    schedulerId,
    paymentApprovalId: scheduler.paymentApprovalId,
    totalBeneficiaries: totalRequested,
    existingPayments: existingCount,
    remainingToInitiate: Math.max(0, totalRequested - existingCount),
    chunkSize,
    queued: true,
    job: {
      id: job.id,
      name: job.name,
      jobId,
      state: jobState,
    },
    message: `Payment initiation queued. It will run in chunks of ${chunkSize}.`,
  };
};

/**
 * TEMP: Initiate payments for CSV-extracted pending beneficiaries (by state + scheduler).
 * Does not use real_relief_request_payments; bank/account data comes from the CSV file.
 */
const initiateCsvPendingReliefPayment = async (reliefId, schedulerId, state, userId, options = {}) => {
  const stateNorm = csvPendingPaymentService.normalizeState(state);
  if (!stateNorm) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'state is required (e.g. KANO, ZAMFARA)');
  }

  const logCtx = () => ({ reliefId, schedulerId, state: stateNorm, userId });
  logger.info(`[initiateCsvPendingReliefPayment] service_start ${JSON.stringify(logCtx())}`);

  const relief = await Relief.findByPk(reliefId);
  if (!relief) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Relief not found');
  }

  const scheduler = await ReliefPaymentScheduler.findByPk(schedulerId);
  if (!scheduler) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Payment scheduler not found');
  }

  if (scheduler.reliefId != null && Number(scheduler.reliefId) !== Number(reliefId)) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Payment scheduler does not belong to this relief');
  }

  if (scheduler.status !== 'approved') {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `Payment scheduler must be approved. Current status: ${scheduler.status}`
    );
  }

  const csvPath = csvPendingPaymentService.resolveCsvPath(options.csvPath);
  const filters = {
    schedulerId,
    state: stateNorm,
    paymentCycle: scheduler.payment_cycle,
  };

  const totalInCsv = await csvPendingPaymentService.countMatchingCsvRows(csvPath, filters);
  if (!totalInCsv) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `No CSV rows for schedulerId=${schedulerId}, state=${stateNorm}, paymentCycle=${scheduler.payment_cycle}`
    );
  }

  const chunkSize = resolvePaymentChunkSize(options.chunkSize);
  const jobId = `initiate-csv-pending:${schedulerId}:${stateNorm}:cycle:${scheduler.payment_cycle}`;

  const existingJob = await paymentInitiationQueue.getJob(jobId);
  if (existingJob) {
    const st = String(await existingJob.getState()).toLowerCase();
    if (st === 'failed') {
      try {
        await existingJob.update({ ...existingJob.data, chunkSize });
        await existingJob.retry();
      } catch (e) {
        await existingJob.remove();
      }
    } else if (st === 'completed') {
      try {
        await existingJob.remove();
      } catch (e) {
        logger.warn(`[initiateCsvPendingReliefPayment] remove completed job failed jobId=${jobId}`);
      }
    }
  }

  let job = await paymentInitiationQueue.getJob(jobId);
  if (!job) {
    job = await paymentInitiationQueue.add(
      'initiate-csv-pending-payments',
      {
        reliefId,
        schedulerId,
        state: stateNorm,
        userId,
        csvPath,
        chunkSize,
      },
      {
        jobId,
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: false,
        removeOnFail: false,
      }
    );
    logger.info(`[initiateCsvPendingReliefPayment] enqueued jobId=${jobId} bullJobId=${job.id} csvRows=${totalInCsv}`);
  }

  const jobState = await job.getState().catch(() => null);

  return {
    source: 'csv-pending',
    reliefId: relief.id,
    schedulerId,
    state: stateNorm,
    paymentCycle: scheduler.payment_cycle,
    csvPath,
    totalInCsv,
    chunkSize,
    queued: true,
    job: {
      id: job.id,
      name: job.name,
      jobId,
      state: jobState,
    },
    message: `CSV pending payment initiation queued for ${stateNorm} (${totalInCsv} rows, chunks of ${chunkSize}).`,
  };
};

/**
 * Initiate payments from DB: real_relief_request_payments for state, minus existing new_payments.
 */
const initiateDbPendingReliefPayment = async (reliefId, schedulerId, userId, options = {}) => {
  const { state, stateId, paymentCycle, chunkSize: chunkSizeOpt } = options;
  const stateFilter = await dbPendingPaymentService.resolveStateFilter({ state, stateId });
  const cycle = Number(paymentCycle);

  if (!Number.isFinite(cycle)) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'paymentCycle is required');
  }

  const logCtx = () => ({
    reliefId,
    schedulerId,
    state: stateFilter.stateName,
    stateId: stateFilter.stateId,
    paymentCycle: cycle,
    userId,
  });
  logger.info(`[initiateDbPendingReliefPayment] service_start ${JSON.stringify(logCtx())}`);

  const relief = await Relief.findByPk(reliefId);
  if (!relief) throw new ApiError(httpStatus.NOT_FOUND, 'Relief not found');

  const scheduler = await ReliefPaymentScheduler.findByPk(schedulerId);
  if (!scheduler) throw new ApiError(httpStatus.NOT_FOUND, 'Payment scheduler not found');

  if (scheduler.reliefId != null && Number(scheduler.reliefId) !== Number(reliefId)) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Payment scheduler does not belong to this relief');
  }

  if (scheduler.status !== 'approved') {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `Payment scheduler must be approved. Current status: ${scheduler.status}`
    );
  }

  if (Number(scheduler.payment_cycle) !== cycle) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `paymentCycle ${cycle} does not match scheduler payment_cycle ${scheduler.payment_cycle}`
    );
  }

  const queryCtx = {
    paymentApprovalId: scheduler.paymentApprovalId,
    schedulerId,
    paymentCycle: cycle,
    stateName: stateFilter.stateName,
  };

  let totalOnApproval;
  let alreadyInNewPayments;
  let totalPending;
  try {
    [totalOnApproval, alreadyInNewPayments] = await Promise.all([
      dbPendingPaymentService.withDbRetry('countApprovalEligible', () =>
        dbPendingPaymentService.countApprovalEligibleForState(queryCtx)
      ),
      dbPendingPaymentService.withDbRetry('countExistingNewPayments', () =>
        dbPendingPaymentService.countExistingNewPayments(queryCtx)
      ),
    ]);
    totalPending = Math.max(0, totalOnApproval - alreadyInNewPayments);
    logger.info(
      `[initiateDbPendingReliefPayment] counts eligible=${totalOnApproval} existing=${alreadyInNewPayments} pending=${totalPending}`
    );
  } catch (countErr) {
    logger.error(`[initiateDbPendingReliefPayment] count FAILED msg=${countErr.message}`);
    throw new ApiError(
      httpStatus.SERVICE_UNAVAILABLE,
      `Could not load pending beneficiary counts. Try again. (${countErr.message})`
    );
  }

  if (!totalPending) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `No pending beneficiaries for ${stateFilter.stateName} cycle ${cycle}. On approval: ${totalOnApproval}, already in new_payments: ${alreadyInNewPayments}.`
    );
  }

  const chunkSize = resolvePaymentChunkSize(chunkSizeOpt);
  const jobId = `initiate-db-pending:${schedulerId}:${stateFilter.stateName}:cycle:${cycle}`;

  const existingJob = await paymentInitiationQueue.getJob(jobId);
  if (existingJob) {
    const st = String(await existingJob.getState()).toLowerCase();
    if (st === 'failed') {
      try {
        await existingJob.update({ ...existingJob.data, chunkSize });
        await existingJob.retry();
      } catch (e) {
        await existingJob.remove();
      }
    } else if (st === 'completed') {
      try {
        await existingJob.remove();
      } catch (e) {
        logger.warn(`[initiateDbPendingReliefPayment] remove completed job failed jobId=${jobId}`);
      }
    }
  }

  let job = await paymentInitiationQueue.getJob(jobId);
  if (!job) {
    job = await paymentInitiationQueue.add(
      'initiate-db-pending-payments',
      {
        reliefId,
        schedulerId,
        state: stateFilter.stateName,
        stateId: stateFilter.stateId,
        paymentCycle: cycle,
        userId,
        chunkSize,
        totalPending,
      },
      {
        jobId,
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: false,
        removeOnFail: false,
      }
    );
    logger.info(
      `[initiateDbPendingReliefPayment] enqueued jobId=${jobId} pending=${totalPending} chunkSize=${chunkSize}`
    );
  }

  const jobState = await job.getState().catch(() => null);

  return {
    source: 'db-pending',
    reliefId: relief.id,
    schedulerId,
    state: stateFilter.stateName,
    stateId: stateFilter.stateId,
    paymentCycle: cycle,
    paymentApprovalId: scheduler.paymentApprovalId,
    totalOnApprovalForState: totalOnApproval,
    alreadyInNewPayments,
    totalPending,
    chunkSize,
    queued: true,
    job: { id: job.id, name: job.name, jobId, state: jobState },
    message: `DB pending initiation queued (dedicated worker) for ${stateFilter.stateName}: ${totalPending} to send (${alreadyInNewPayments} already in new_payments).`,
  };
};

const PAYMENT_INITIATION_JOB_NAMES = new Set(['initiate-relief-payments', 'initiate-db-pending-payments']);
/** @deprecated use PAYMENT_INITIATION_JOB_NAMES */
const PAYMENT_INITIATION_JOB_NAME = 'initiate-relief-payments';

/**
 * List Bull jobs on `payment-initiation` for this relief (from POST .../payments/initiate).
 * @param {number|string} reliefId
 * @param {{ limit?: number|string, schedulerId?: number|string, states?: string }} options
 */
const listReliefPaymentInitiationJobs = async (reliefId, options = {}) => {
  const rid = Number(reliefId);
  if (!Number.isFinite(rid)) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid reliefId');
  }

  const limit = Math.min(200, Math.max(1, parseInt(options.limit, 10) || 50));
  const perState = Math.min(100, Math.max(10, limit));
  const schedulerIdFilter =
    options.schedulerId != null && options.schedulerId !== ''
      ? Number(options.schedulerId)
      : null;

  const rawStates = (options.states || 'waiting,active,delayed,completed,failed').split(',');
  const allowed = new Set(['waiting', 'active', 'delayed', 'completed', 'failed', 'paused']);
  const states = rawStates.map((s) => s.trim().toLowerCase()).filter((s) => allowed.has(s));
  if (!states.length) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'No valid job states. Use: waiting, active, delayed, completed, failed, paused');
  }

  const seen = new Set();
  const collected = [];

  for (const state of states) {
    let jobs = [];
    try {
      jobs = await paymentInitiationQueue.getJobs([state], 0, perState - 1);
    } catch (e) {
      logger.warn(`[listReliefPaymentInitiationJobs] getJobs failed state=${state} err=${e.message}`);
      continue;
    }
    for (const job of jobs || []) {
      if (!job || seen.has(job.id)) continue;
      const data = job.data || {};
      if (Number(data.reliefId) !== rid) continue;
      if (!PAYMENT_INITIATION_JOB_NAMES.has(job.name)) continue;
      if (
        schedulerIdFilter != null &&
        Number.isFinite(schedulerIdFilter) &&
        Number(data.schedulerId) !== schedulerIdFilter
      ) {
        continue;
      }
      seen.add(job.id);
      collected.push({ job, hintState: state });
    }
  }

  collected.sort((a, b) => (b.job.timestamp || 0) - (a.job.timestamp || 0));
  const sliced = collected.slice(0, limit);

  const jobs = await Promise.all(
    sliced.map(async ({ job, hintState }) => {
      const actualState = (await job.getState().catch(() => hintState)) || hintState;
      let returnvalue = job.returnvalue;
      if (returnvalue != null) {
        try {
          const serialized = typeof returnvalue === 'string' ? returnvalue : JSON.stringify(returnvalue);
          if (serialized.length > 8000) {
            returnvalue = { truncated: true, length: serialized.length, preview: serialized.slice(0, 4000) };
          } else if (typeof returnvalue === 'string') {
            try {
              returnvalue = JSON.parse(returnvalue);
            } catch (_) {
              /* keep string */
            }
          }
        } catch (_) {
          returnvalue = { _serializationError: true };
        }
      }

      let progressVal =
        job._progress != null
          ? job._progress
          : typeof job.progress === 'number'
            ? job.progress
            : typeof job.progress === 'function'
              ? (() => {
                  try {
                    return job.progress();
                  } catch (_) {
                    return null;
                  }
                })()
              : null;

      return {
        bullJobId: job.id,
        definedJobId: job.opts && job.opts.jobId,
        name: job.name,
        state: actualState,
        data: job.data,
        progress: progressVal,
        attemptsMade: job.attemptsMade,
        optsAttempts: job.opts && job.opts.attempts,
        timestamp: job.timestamp,
        processedOn: job.processedOn,
        finishedOn: job.finishedOn,
        failedReason: job.failedReason,
        stacktrace: job.stacktrace,
        returnvalue,
      };
    })
  );

  let queueJobCounts = null;
  try {
    queueJobCounts = await paymentInitiationQueue.getJobCounts();
  } catch (e) {
    logger.warn(`[listReliefPaymentInitiationJobs] getJobCounts failed err=${e.message}`);
  }

  return {
    reliefId: rid,
    queueName: 'payment-initiation',
    jobName: PAYMENT_INITIATION_JOB_NAME,
    initiationJobNames: Array.from(PAYMENT_INITIATION_JOB_NAMES),
    queueJobCounts,
    jobs,
  };
};

/**
 * Remove one payment initiation job from Redis if it belongs to this relief
 * (`initiate-relief-payments` or `initiate-db-pending-payments`).
 * Active jobs cannot be removed (worker may be running them).
 * @param {number|string} reliefId
 * @param {number|string} bullJobId - Bull job id (numeric string)
 */
const removeReliefPaymentInitiationJob = async (reliefId, bullJobId) => {
  const rid = Number(reliefId);
  if (!Number.isFinite(rid)) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid reliefId');
  }
  const jobKey = String(bullJobId).trim();
  if (!/^\d+$/.test(jobKey)) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'bullJobId must be a numeric Bull job id');
  }

  const job = await paymentInitiationQueue.getJob(jobKey);
  if (!job) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Job not found');
  }
  if (!PAYMENT_INITIATION_JOB_NAMES.has(job.name)) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Job is not a payment initiation job');
  }
  const data = job.data || {};
  if (Number(data.reliefId) !== rid) {
    throw new ApiError(httpStatus.FORBIDDEN, 'Job does not belong to this relief');
  }

  const state = (await job.getState().catch(() => null)) || 'unknown';
  if (state === 'active') {
    throw new ApiError(
      httpStatus.CONFLICT,
      'Job is active; wait for it to finish or stop the worker before removing it from Redis'
    );
  }

  await job.remove();
  logger.info(`[removeReliefPaymentInitiationJob] removed bullJobId=${jobKey} reliefId=${rid} previousState=${state}`);
  return { reliefId: rid, bullJobId: jobKey, previousState: state, removed: true };
};

/**
 * Bulk-remove initiation jobs for this relief from Redis (same filters as list).
 * Caps removals per request to avoid long requests. Call again if needed.
 * Default states: completed,failed,waiting,delayed (not active).
 * @param {number|string} reliefId
 * @param {{ states?: string, schedulerId?: number|string, maxRemovals?: number|string }} options
 */
const clearReliefPaymentInitiationJobs = async (reliefId, options = {}) => {
  const rid = Number(reliefId);
  if (!Number.isFinite(rid)) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid reliefId');
  }

  const maxRemovals = Math.min(2000, Math.max(1, parseInt(options.maxRemovals, 10) || 500));
  const schedulerIdFilter =
    options.schedulerId != null && options.schedulerId !== ''
      ? Number(options.schedulerId)
      : null;

  const rawStates = (options.states || 'completed,failed,waiting,delayed,paused').split(',');
  const allowed = new Set(['waiting', 'active', 'delayed', 'completed', 'failed', 'paused']);
  const states = rawStates.map((s) => s.trim().toLowerCase()).filter((s) => allowed.has(s));
  if (!states.length) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'No valid job states. Use: waiting, active, delayed, completed, failed, paused');
  }

  const removed = [];
  const seen = new Set();
  let removedCount = 0;

  for (const state of states) {
    if (removedCount >= maxRemovals) break;
    let jobs = [];
    try {
      jobs = await paymentInitiationQueue.getJobs([state], 0, 999);
    } catch (e) {
      logger.warn(`[clearReliefPaymentInitiationJobs] getJobs failed state=${state} err=${e.message}`);
      continue;
    }
    for (const job of jobs || []) {
      if (removedCount >= maxRemovals) break;
      if (!job || seen.has(job.id)) continue;
      const data = job.data || {};
      if (Number(data.reliefId) !== rid) continue;
      if (!PAYMENT_INITIATION_JOB_NAMES.has(job.name)) continue;
      if (
        schedulerIdFilter != null &&
        Number.isFinite(schedulerIdFilter) &&
        Number(data.schedulerId) !== schedulerIdFilter
      ) {
        continue;
      }

      const actualState = (await job.getState().catch(() => state)) || state;
      if (actualState === 'active') {
        logger.warn(`[clearReliefPaymentInitiationJobs] skip active job bullJobId=${job.id} reliefId=${rid}`);
        continue;
      }

      try {
        await job.remove();
        seen.add(job.id);
        removed.push({ bullJobId: String(job.id), state: actualState, definedJobId: job.opts && job.opts.jobId });
        removedCount += 1;
      } catch (e) {
        logger.warn(`[clearReliefPaymentInitiationJobs] remove failed bullJobId=${job.id} err=${e.message}`);
      }
    }
  }

  let queueJobCounts = null;
  try {
    queueJobCounts = await paymentInitiationQueue.getJobCounts();
  } catch (e) {
    logger.warn(`[clearReliefPaymentInitiationJobs] getJobCounts failed err=${e.message}`);
  }

  logger.info(
    `[clearReliefPaymentInitiationJobs] reliefId=${rid} removedCount=${removedCount} states=${states.join(',')} maxRemovals=${maxRemovals}`
  );

  return {
    reliefId: rid,
    queueName: 'payment-initiation',
    jobName: PAYMENT_INITIATION_JOB_NAME,
    initiationJobNames: Array.from(PAYMENT_INITIATION_JOB_NAMES),
    removedCount,
    maxRemovals,
    statesScanned: states,
    removed,
    queueJobCounts,
    note:
      removedCount >= maxRemovals
        ? 'Removal cap reached; call again to clear more jobs, or narrow with schedulerId.'
        : undefined,
  };
};

/**
 * Get payment status for a relief scheduler (all transactions on that scheduler)
 * @param {number} reliefId - Relief ID
 * @param {number} schedulerId - Relief payment scheduler ID
 * @returns {Promise<Object>} Payment statistics and transactions for the scheduler
 */
const getPaymentStatus = async (reliefId, schedulerId) => {
  const scheduler = await ReliefPaymentScheduler.findByPk(schedulerId, {
    include: [{ association: 'paymentApproval', attributes: ['reliefId'] }],
  });
  if (!scheduler) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Payment scheduler not found');
  }
  const schedulerReliefId = scheduler.paymentApproval?.reliefId;
  if (schedulerReliefId != null && Number(schedulerReliefId) !== Number(reliefId)) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Payment scheduler does not belong to this relief');
  }

  const paymentWhere = { reliefId, reliefPaymentSchedulerId: schedulerId };

  const stats = await Payment.findAll({
    where: paymentWhere,
    attributes: [
      'status',
      [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
      [sequelize.fn('SUM', sequelize.col('amount')), 'total'],
    ],
    group: ['status'],
    raw: true,
  });

  const totalPayments = await Payment.count({ where: paymentWhere });
  const totalAmount = await Payment.sum('amount', { where: paymentWhere });

  const statusMap = {
    pending: { count: 0, total: '0.00', percentage: 0 },
    processing: { count: 0, total: '0.00', percentage: 0 },
    success: { count: 0, total: '0.00', percentage: 0 },
    failed: { count: 0, total: '0.00', percentage: 0 },
  };

  stats.forEach((stat) => {
    const count = parseInt(stat.count, 10);
    const percentage = totalPayments > 0 ? ((count / totalPayments) * 100).toFixed(2) : 0;
    statusMap[stat.status] = {
      count,
      total: stat.total || '0.00',
      percentage: parseFloat(percentage),
    };
  });

  // Calculate processed percentage (success + failed)
  const processedCount = (statusMap.success.count + statusMap.failed.count);
  const processedPercentage = totalPayments > 0
    ? parseFloat(((processedCount / totalPayments) * 100).toFixed(2))
    : 0;

  // Get queue information to understand why payments are pending
  let queueInfo = null;
  try {
    // Get all pending payments for this scheduler
    const pendingPayments = await Payment.findAll({
      where: {
        ...paymentWhere,
        status: 'pending'
      },
      attributes: ['id', 'amount'],
    });

    if (pendingPayments.length > 0) {
      // Get all payment IDs for this scheduler (to filter queue jobs)
      const schedulerPaymentIds = new Set(
        (await Payment.findAll({ where: paymentWhere, attributes: ['id'] })).map(p => p.id)
      );

      // Get queue jobs - use larger range for completed/failed to catch all jobs
      const [waiting, active, completed, failed] = await Promise.all([
        paymentProcessingQueue.getWaiting(),
        paymentProcessingQueue.getActive(),
        paymentProcessingQueue.getCompleted(0, 999),
        paymentProcessingQueue.getFailed(0, 999),
      ]);

      logger.info(`Queue status for relief ${reliefId} scheduler ${schedulerId}: ${waiting.length} waiting, ${active.length} active`);

      // Filter jobs for this scheduler's payments
      const filterJobsByPaymentIds = (jobs) => {
        return jobs
          .filter(job => job.data && job.data.paymentId && schedulerPaymentIds.has(job.data.paymentId))
          .map(job => job.data.paymentId);
      };

      const waitingPaymentIds = new Set(filterJobsByPaymentIds(waiting));
      const activePaymentIds = new Set(filterJobsByPaymentIds(active));
      const completedPaymentIds = new Set(filterJobsByPaymentIds(completed));
      const failedPaymentIds = new Set(filterJobsByPaymentIds(failed));

      // Analyze pending payments
      const pendingInQueue = pendingPayments.filter(p => waitingPaymentIds.has(p.id));
      const pendingInActive = pendingPayments.filter(p => activePaymentIds.has(p.id));

      // Check for payments that have completed/failed jobs but are still marked as pending (data inconsistency)
      const pendingWithCompletedJob = pendingPayments.filter(p => completedPaymentIds.has(p.id));
      const pendingWithFailedJob = pendingPayments.filter(p => failedPaymentIds.has(p.id));

      // Payments that are truly not in queue (no job found in any state)
      const pendingNotInQueue = pendingPayments.filter(
        p => !waitingPaymentIds.has(p.id)
          && !activePaymentIds.has(p.id)
          && !completedPaymentIds.has(p.id)
          && !failedPaymentIds.has(p.id)
      );

      // Calculate amounts
      const waitingAmount = pendingInQueue.reduce((sum, p) => sum + parseFloat(p.amount || 0), 0);
      const activeAmount = pendingInActive.reduce((sum, p) => sum + parseFloat(p.amount || 0), 0);
      const notInQueueAmount = pendingNotInQueue.reduce((sum, p) => sum + parseFloat(p.amount || 0), 0);
      const completedJobAmount = pendingWithCompletedJob.reduce((sum, p) => sum + parseFloat(p.amount || 0), 0);
      const failedJobAmount = pendingWithFailedJob.reduce((sum, p) => sum + parseFloat(p.amount || 0), 0);

      // Determine overall status
      const hasDataInconsistency = pendingWithCompletedJob.length > 0 || pendingWithFailedJob.length > 0;
      const hasMissingJobs = pendingNotInQueue.length > 0;
      const overallStatus = hasDataInconsistency ? 'error' : (hasMissingJobs ? 'warning' : 'ok');

      queueInfo = {
        waiting: {
          count: pendingInQueue.length,
          total: waitingAmount.toFixed(2),
          message: pendingInQueue.length > 0
            ? `${pendingInQueue.length} payments are waiting in queue to be processed`
            : 'No payments waiting in queue',
        },
        active: {
          count: pendingInActive.length,
          total: activeAmount.toFixed(2),
          message: pendingInActive.length > 0
            ? `${pendingInActive.length} payments are currently being processed`
            : 'No payments currently being processed',
        },
        dataInconsistency: {
          count: pendingWithCompletedJob.length + pendingWithFailedJob.length,
          total: (completedJobAmount + failedJobAmount).toFixed(2),
          message: hasDataInconsistency
            ? `⚠️ CRITICAL: ${pendingWithCompletedJob.length + pendingWithFailedJob.length} payments have completed/failed jobs but are still marked as pending. Payment status may not have been updated.`
            : 'No data inconsistencies found',
          withCompletedJob: {
            count: pendingWithCompletedJob.length,
            total: completedJobAmount.toFixed(2),
            paymentIds: pendingWithCompletedJob.map(p => p.id),
          },
          withFailedJob: {
            count: pendingWithFailedJob.length,
            total: failedJobAmount.toFixed(2),
            paymentIds: pendingWithFailedJob.map(p => p.id),
          },
        },
        notInQueue: {
          count: pendingNotInQueue.length,
          total: notInQueueAmount.toFixed(2),
          message: pendingNotInQueue.length > 0
            ? `⚠️ ${pendingNotInQueue.length} pending payments have NO jobs in queue. Jobs may have been removed or never created. These payments need to be re-queued.`
            : 'All pending payments are in queue',
          paymentIds: pendingNotInQueue.map(p => p.id),
        },
        summary: {
          totalPending: pendingPayments.length,
          inQueue: pendingInQueue.length + pendingInActive.length,
          notInQueue: pendingNotInQueue.length,
          dataInconsistency: pendingWithCompletedJob.length + pendingWithFailedJob.length,
          status: overallStatus,
          recommendation: hasDataInconsistency
            ? 'Check payment records - jobs completed but payment status not updated. May need manual intervention.'
            : hasMissingJobs
              ? 'Re-queue missing payments using the retry endpoint or re-initiate payment for this relief.'
              : 'All pending payments are properly queued.',
        },
      };
    } else {
      queueInfo = {
        message: 'No pending payments to track in queue',
      };
    }
  } catch (error) {
    logger.error(`Error getting queue info for relief ${reliefId}:`, error);
    queueInfo = {
      error: 'Unable to retrieve queue information',
      message: error.message,
    };
  }

  // Fetch all transactions (payments) for this scheduler with beneficiary info
  let transactions = [];
  try {
    transactions = await Payment.findAll({
      where: paymentWhere,
      include: [
        {
          model: Beneficiary,
          as: 'beneficiary',
          attributes: ['id', 'firstName', 'surname', 'otherName', 'fullName', 'accountNo', 'bankName', 'accountName'],
        },
      ],
      attributes: [
        'id',
        'beneficiaryId',
        'amount',
        'currency',
        'status',
        'paymentIdentifier',
        'batchRef',
        'reference',
        'failureReason',
        'processedAt',
        'retryCount',
        'metadata',
        'createdAt',
        'updatedAt',
      ],
      order: [['createdAt', 'ASC']],
    });
  } catch (error) {
    logger.error(`Error fetching transactions for scheduler ${schedulerId}:`, error);
  }

  return {
    reliefId,
    schedulerId,
    totalPayments,
    totalAmount: totalAmount ? totalAmount.toString() : '0.00',
    processedPercentage,
    statusBreakdown: statusMap,
    queueInfo,
    transactions, // All transactions (payments) for this scheduler
  };
};

/**
 * Get comprehensive payment summary for a relief
 * @param {Object} relief - Relief object with beneficiaries count
 * @returns {Promise<Object>} Payment summary
 */
const getReliefPaymentSummary = async (relief) => {
  const { Relief } = require('../models/relief.model');
  const { Beneficiary } = require('../models/beneficiary.model');
  const { Op } = require('sequelize');

  // Get actual beneficiary count (matched beneficiaries linked to this relief)
  const beneficiaryCount = await Beneficiary.count({
    include: [{
      association: 'reliefs',
      where: { id: relief.id },
      attributes: [],
    }],
  });

  // Get total beneficiaries in system (for comparison)
  const totalBeneficiariesInSystem = await Beneficiary.count();

  // Get payment statistics
  const paymentStats = await Payment.findAll({
    where: { reliefId: relief.id },
    attributes: [
      'status',
      [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
      [sequelize.fn('SUM', sequelize.col('amount')), 'total'],
    ],
    group: ['status'],
    raw: true,
  });

  // Calculate total amount paid (only successful payments)
  const totalPaid = await Payment.sum('amount', {
    where: {
      reliefId: relief.id,
      status: 'success',
    },
  }) || 0;

  // Calculate total amount failed
  const totalFailed = await Payment.sum('amount', {
    where: {
      reliefId: relief.id,
      status: 'failed',
    },
  }) || 0;

  // Calculate total amount pending/processing
  const totalPending = await Payment.sum('amount', {
    where: {
      reliefId: relief.id,
      status: { [Op.in]: ['pending', 'processing'] },
    },
  }) || 0;

  // Payment status breakdown
  const statusBreakdown = {
    success: { count: 0, amount: '0.00', percentage: 0 },
    failed: { count: 0, amount: '0.00', percentage: 0 },
    pending: { count: 0, amount: '0.00', percentage: 0 },
    processing: { count: 0, amount: '0.00', percentage: 0 },
  };

  let totalPayments = 0;
  paymentStats.forEach((stat) => {
    const count = parseInt(stat.count, 10);
    totalPayments += count;
    statusBreakdown[stat.status] = {
      count,
      amount: stat.total ? parseFloat(stat.total).toFixed(2) : '0.00',
      percentage: 0, // Will calculate after we have total
    };
  });

  // Calculate percentages
  if (totalPayments > 0) {
    Object.keys(statusBreakdown).forEach((status) => {
      statusBreakdown[status].percentage = parseFloat(
        ((statusBreakdown[status].count / totalPayments) * 100).toFixed(2)
      );
    });
  }

  // Calculate total amount to be disbursed
  let totalAmountToDisburse = 0;
  if (relief.amountPerBenefactor && beneficiaryCount > 0) {
    if (relief.paymentType === 'recurrent' && relief.numberOfPaymentCycles) {
      // For recurrent: amountPerBenefactor * beneficiaries * numberOfPaymentCycles
      totalAmountToDisburse = parseFloat(relief.amountPerBenefactor) * beneficiaryCount * relief.numberOfPaymentCycles;
    } else {
      // For one-time: amountPerBenefactor * beneficiaries
      totalAmountToDisburse = parseFloat(relief.amountPerBenefactor) * beneficiaryCount;
    }
  }

  // Calculate payment cycles
  let cyclesCompleted = 0;
  let cyclesRemaining = 0;
  let currentCycle = 0;

  if (relief.paymentType === 'recurrent' && relief.numberOfPaymentCycles) {
    // Count unique payment cycles (assuming each payment has a cycle number in metadata or we count by unique dates)
    // For now, we'll estimate cycles based on successful payments per beneficiary
    if (beneficiaryCount > 0) {
      const successfulPaymentsPerBeneficiary = statusBreakdown.success.count / beneficiaryCount;
      cyclesCompleted = Math.floor(successfulPaymentsPerBeneficiary);
      currentCycle = Math.ceil(successfulPaymentsPerBeneficiary);
      cyclesRemaining = Math.max(0, relief.numberOfPaymentCycles - currentCycle);
    } else {
      cyclesRemaining = relief.numberOfPaymentCycles;
    }
  } else {
    // One-time payment
    cyclesCompleted = statusBreakdown.success.count > 0 ? 1 : 0;
    currentCycle = statusBreakdown.success.count > 0 ? 1 : 0;
    cyclesRemaining = statusBreakdown.success.count === beneficiaryCount ? 0 : 1;
  }

  return {
    totalAmountToDisburse: totalAmountToDisburse.toFixed(2),
    totalAmountPaid: totalPaid.toFixed(2),
    totalAmountFailed: totalFailed.toFixed(2),
    totalAmountPending: totalPending.toFixed(2),
    beneficiaryCount, // Backward compatibility
    beneficiaries: {
      matchedCount: beneficiaryCount, // Beneficiaries linked to this relief
      totalInSystem: totalBeneficiariesInSystem, // Total beneficiaries in system
    },
    totalPayments,
    paymentStatusBreakdown: statusBreakdown,
    paymentCycles: {
      totalCycles: relief.numberOfPaymentCycles || (relief.paymentType === 'one-time' ? 1 : 0),
      cyclesCompleted,
      currentCycle,
      cyclesRemaining,
      isCompleted: cyclesRemaining === 0 && statusBreakdown.success.count === beneficiaryCount * (relief.numberOfPaymentCycles || 1),
    },
    amountPerBenefactor: relief.amountPerBenefactor ? parseFloat(relief.amountPerBenefactor).toFixed(2) : '0.00',
    paymentType: relief.paymentType,
    paymentCycle: relief.paymentCycle,
  };
};

/**
 * Get payments for a relief with pagination
 * @param {number} reliefId - Relief ID
 * @param {Object} options - Pagination options
 * @returns {Promise<Object>} Paginated payments
 */
const getReliefPayments = async (reliefId, options) => {
  const where = { reliefId };
  if (options.status) {
    where.status = options.status;
  }
  const schedulerId = options.schedulerId ?? options.reliefSchedulerId;
  if (schedulerId) {
    // NewPayment uses `schedulerId` (not `reliefPaymentSchedulerId`)
    where.schedulerId = schedulerId;
  }
  if (options.stateId) {
    where.stateId = options.stateId;
  }
  if (options.beneficiaryId) {
    where.beneficiaryId = options.beneficiaryId;
  }
  if (options.payment_cycle) {
    where.payment_cycle = options.payment_cycle;
  }
  if (options.batchRef) {
    where.batchRef = options.batchRef;
  }
  if (options.paymentIdentifier) {
    where.paymentIdentifier = options.paymentIdentifier;
  }

  // Convert page and paginate to numbers (they come as strings from query params)
  const page = parseInt(options.page, 10) || 1;
  const paginate = parseInt(options.paginate, 10) || 25;

  const toFixed2 = (value) => {
    const n = Number(value || 0);
    if (Number.isNaN(n)) return '0.00';
    return n.toFixed(2);
  };

  const stripDotZero = (value) => {
    if (value == null) return '0';
    const s = String(value);
    return s.replace(/\.00$/, '');
  };

  const paginated = await NewPayment.paginate({
    where,
    page,
    paginate,
    order: [[options.sortBy || 'createdAt', options.sortOrder || 'desc']],
    include: [
      // Legacy beneficiary join (older NewPayment rows)
      {
        model: Beneficiary,
        as: 'beneficiary_new_payments',
        attributes: [
          'id',
          'firstName',
          'surname',
          'fullName',
          'accountNo',
          'bankName',
          'stateOfOrigin',
          'cityOfOrigin',
          'stateOfResidence',
          'cityOfResidence',
        ],
        required: false,
      },
      {
        model: RealBeneficiary,
        as: 'real_beneficiary_new_payments',
        attributes: ['id', 'firstName', 'surname', 'fullName', 'accountNo', 'bankName', 'stateOfOrigin', 'cityOfOrigin', 'stateOfResidence', 'cityOfResidence'],
        required: false,
      },
    ],
  });

  const { docs, pages, total } = paginated;

  // Backward compatibility: frontend expects `beneficiary_new_payments`.
  // If this NewPayment is linked via realBeneficiaryId, expose that under the legacy alias.
  docs.forEach((p) => {
    const legacy = p && (p.beneficiary_new_payments || p.get?.('beneficiary_new_payments'));
    const real = p && (p.real_beneficiary_new_payments || p.get?.('real_beneficiary_new_payments'));
    if (!legacy && real) {
      p.setDataValue('beneficiary_new_payments', real);
    }
  });

  const [stats, totalPayments, totalAmount, pendingPayments] = await Promise.all([
    NewPayment.findAll({
      where,
      attributes: ['status', [sequelize.fn('COUNT', sequelize.col('id')), 'count'], [sequelize.fn('SUM', sequelize.col('amount')), 'total']],
      group: ['status'],
      raw: true,
    }),
    NewPayment.count({ where }),
    NewPayment.sum('amount', { where }),
    NewPayment.findAll({
      where: { ...where, status: 'pending' },
      attributes: ['id', 'amount'],
      raw: true,
    }),
  ]);

  const statusMap = {
    pending: { count: 0, total: '0.00', percentage: 0 },
    processing: { count: 0, total: '0.00', percentage: 0 },
    success: { count: 0, total: '0.00', percentage: 0 },
    failed: { count: 0, total: '0.00', percentage: 0 },
  };

  stats.forEach((stat) => {
    const count = parseInt(stat.count, 10);
    const percentage = totalPayments > 0 ? ((count / totalPayments) * 100).toFixed(2) : 0;
    statusMap[stat.status] = {
      count,
      total: toFixed2(stat.total),
      percentage: parseFloat(percentage),
    };
  });

  // Calculate processed percentage (success + failed)
  const processedCount = statusMap.success.count + statusMap.failed.count;
  const processedPercentage = totalPayments > 0 ? parseFloat(((processedCount / totalPayments) * 100).toFixed(2)) : 0;

  // Lightweight queue info (only if there are pending payments)
  let queueInfo = null;
  try {
    if (!pendingPayments.length) {
      queueInfo = { message: 'No pending payments to track in queue' };
    } else {
      const pendingIds = new Set(pendingPayments.map((p) => p.id));
      const [waiting, active] = await Promise.all([paymentProcessingQueue.getWaiting(), paymentProcessingQueue.getActive()]);

      const inWaiting = waiting.filter((job) => job?.data?.paymentId && pendingIds.has(job.data.paymentId)).length;
      const inActive = active.filter((job) => job?.data?.paymentId && pendingIds.has(job.data.paymentId)).length;

      queueInfo = {
        pending: {
          count: pendingPayments.length,
          inWaiting,
          inActive,
          message:
            inWaiting + inActive > 0
              ? `${inWaiting + inActive} of ${pendingPayments.length} pending payments currently have jobs in queue`
              : `${pendingPayments.length} pending payments have no jobs in queue`,
        },
      };
    }
  } catch (error) {
    logger.error(`Error getting queue info for relief ${reliefId}:`, error);
    queueInfo = {
      error: 'Unable to retrieve queue information',
      message: error.message,
    };
  }

  return {
    reliefId,
    schedulerId: schedulerId ? Number(schedulerId) : null,
    totalPayments,
    totalAmount: stripDotZero(toFixed2(totalAmount)),
    processedPercentage,
    statusBreakdown: statusMap,
    queueInfo,
    // transactions: docs,
    // Backward compatibility
    payments: docs,
    pagination: {
      limit: paginate,
      page,
      totalResults: total,
      totalPages: pages,
    },
  };
};

/**
 * Retry failed payments for a relief
 * @param {number} reliefId - Relief ID
 * @returns {Promise<Object>} Retry result
 */
const retryFailedPayments = async (reliefId) => {
  const failedPayments = await Payment.findAll({
    where: {
      reliefId,
      status: 'failed',
      retryCount: { [Op.lt]: 3 }, // Only retry if less than 3 attempts
    },
  });

  let queuedCount = 0;

  for (const payment of failedPayments) {
    // Reset status to pending
    await payment.update({
      status: 'pending',
      failureReason: null,
    });

    // Queue for retry
    await paymentProcessingQueue.add(
      'process-payment',
      {
        paymentId: payment.id,
        reliefId: payment.reliefId,
        beneficiaryId: payment.beneficiaryId,
      },
      {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
      }
    );
    queuedCount++;
  }

  return {
    reliefId,
    retriedPayments: queuedCount,
    message: `${queuedCount} failed payments queued for retry`,
  };
};

const requestPaymentApproval = async (reliefId, body, currentUser) => {
  const {
    selectedBeneficiaries,
    beneficiaryFilter,
    fetchType = 'partial',
    date_of_request,
    payment_cycle,
    stateId,
  } = body;

  const mode = String(fetchType || 'partial').toLowerCase();
  if (mode !== 'partial' && mode !== 'full') {
    throw new ApiError(httpStatus.BAD_REQUEST, 'fetchType must be either partial or full');
  }

  const relief = await Relief.findByPk(reliefId);
  if (!relief) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Relief not found');
  }
  if (relief.ncto_approval_status !== 'approved') {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Relief is not yet approved by NCTO admin');
  }
  // have u requested for payment approval before?
  // if (relief.status === 'awaiting-payment-approval') {
  //   throw new ApiError(httpStatus.BAD_REQUEST, 'Payment approval already requested');
  // }
  // if the relief already has a payment approval, throw an error
  // if (relief.paymentApproval) {
  //   throw new ApiError(httpStatus.BAD_REQUEST, 'Relief already has a payment approval');
  // }
  // if (relief.paymentType === 'recurrent' && body.payment_authorization_type == null) {
  //   throw new ApiError(httpStatus.BAD_REQUEST, 'Payment authorization type is required for recurrent payments');
  // }
  const state = await State.findByPk(stateId);
  if (!state) {
    throw new ApiError(httpStatus.NOT_FOUND, 'State not found');
  }
  const stateCode = state.code;
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = pad(now.getDate()) + pad(now.getMonth() + 1) + now.getFullYear() + pad(now.getHours()) + pad(now.getMinutes()) + pad(now.getSeconds());
  const f = beneficiaryFilter || {};
  const cohortTag = (() => {
    const t = body.tag == null ? '' : String(body.tag).trim();
    return t || null;
  })();

  const title = cohortTag
    ? `${stateCode}-${payment_cycle}-${cohortTag}`
    : `${stateCode}-${payment_cycle}-${stamp}`;
  const paymentApproval = await PaymentApproval.create({
    title: title,
    stateId,
    payment_cycle: payment_cycle,
    tag: cohortTag,
    reasonGivenForRequestingPaymentApproval: body.reason,
    reliefId: reliefId,
    requestedBy: currentUser.id,
    documentation: body.documentation,
  });
  // update the relief with the payment authorization type
  relief.payment_authorization_type = body.payment_authorization_type ? body.payment_authorization_type : null;
  relief.status = 'awaiting-payment-approval';
  relief.date_of_request = date_of_request ? date_of_request : null;
  await relief.save();

  /**
   * Must match GET /reliefs/:reliefId/beneficiaries filters (beneficiary cols + intervention through paidCycle).
   */
  const trim = (v) => (v == null ? '' : String(v).trim());
  const like = (v) => ({ [Op.like]: `%${trim(v)}%` });

  const buildBeneficiaryWhere = () => {
    const beneficiaryWhere = {};
    // If frontend did "select all by state" but didn't pass stateOfResidence,
    // default it from the stateId used for this payment approval.
    if (trim(f.stateOfResidence)) beneficiaryWhere.stateOfResidence = like(f.stateOfResidence);
    else beneficiaryWhere.stateOfResidence = like(state.name);

    if (trim(f.cityOfResidence)) beneficiaryWhere.cityOfResidence = like(f.cityOfResidence);
    // Backward-compat: old snapshot had community/ward; RealBeneficiary stores origin fields.
    if (trim(f.community)) beneficiaryWhere.communityOfOrigin = like(f.community);
    if (trim(f.ward)) beneficiaryWhere.wardOfOrigin = like(f.ward);
    if (trim(f.register)) beneficiaryWhere.register = like(f.register);
    if (trim(f.legacyId)) beneficiaryWhere.legacyId = like(f.legacyId);
    if (trim(f.accountNo)) beneficiaryWhere.accountNo = like(f.accountNo);
    if (trim(f.bankName)) beneficiaryWhere.bankName = like(f.bankName);
    if (trim(f.telephoneNo)) beneficiaryWhere.telephoneNo = like(f.telephoneNo);
    if (trim(f.fullName)) beneficiaryWhere.fullName = like(f.fullName);
    if (trim(f.nin)) beneficiaryWhere.nin = like(f.nin);
    if (trim(f.bvn)) beneficiaryWhere.bvn = like(f.bvn);
    if (trim(f.stateOfOrigin)) beneficiaryWhere.stateOfOrigin = like(f.stateOfOrigin);
    if (trim(f.sex)) beneficiaryWhere.sex = trim(f.sex).toLowerCase();
    if (typeof f.hasBeenVerified === 'boolean') beneficiaryWhere.hasBeenVerified = f.hasBeenVerified;

    // Legacy: isDueForPayment=true|false (exact match). Prefer tag for new cohort uploads.
    if (typeof body.isDueForPayment === 'boolean') beneficiaryWhere.isDueForPayment = body.isDueForPayment;
    else if (typeof f.isDueForPayment === 'boolean') beneficiaryWhere.isDueForPayment = f.isDueForPayment;

    // Tag cohort (exact match) — send once on the request body as `tag`, not inside beneficiaryFilter.
    if (cohortTag) beneficiaryWhere.tag = cohortTag;

    return beneficiaryWhere;
  };

  const buildIncludeReliefWithPaymentRound = () => {
    const throughWhere = { reliefId };
    const hasPaymentCycle =
      payment_cycle !== undefined && payment_cycle !== null && String(payment_cycle).trim() !== '';
    if (hasPaymentCycle) {
      applyPaymentRoundToWhere(throughWhere, payment_cycle);
    }
    return {
      model: Relief,
      as: 'real_intervention_reliefs',
      where: { id: reliefId },
      required: true,
      through: {
        where: throughWhere,
        attributes: [],
      },
    };
  };

  const findMatchingRealBeneficiaryIds = async (beneficiaryWhere) => {
    const rows = await RealBeneficiary.findAll({
      where: beneficiaryWhere,
      attributes: ['id'],
      include: [buildIncludeReliefWithPaymentRound()],
      group: ['real_beneficiary.id'],
      raw: true,
      subQuery: false,
    });
    return rows.map((r) => r.id).filter(Boolean);
  };

  let realBeneficiaryIds;
  if (mode === 'full') {
    realBeneficiaryIds = await findMatchingRealBeneficiaryIds(buildBeneficiaryWhere());
  } else {
    if (!selectedBeneficiaries || selectedBeneficiaries.length === 0) {
      throw new ApiError(httpStatus.BAD_REQUEST, 'Selected beneficiaries are required');
    }
    const where = buildBeneficiaryWhere();
    where.id = { [Op.in]: [...new Set(selectedBeneficiaries)] };
    realBeneficiaryIds = await findMatchingRealBeneficiaryIds(where);
  }

  if (!realBeneficiaryIds || realBeneficiaryIds.length === 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'No beneficiaries matched your selection');
  }

  // Create join rows in batches to avoid oversized queries
  const batchSize = 5000;
  for (let i = 0; i < realBeneficiaryIds.length; i += batchSize) {
    // eslint-disable-next-line no-await-in-loop
    await RealReliefRequestPayment.bulkCreate(
      realBeneficiaryIds.slice(i, i + batchSize).map((realBeneficiaryId) => ({
        paymentApprovalId: paymentApproval.id,
        realBeneficiaryId,
      })),
      { ignoreDuplicates: true }
    );
  }

  await paymentApproval.save();
  // set the relief for the payment approval and save the payment approval
  await paymentApproval.setRelief(relief);
  await paymentApproval.save();
  // Send email and in-app notifications to users with review permissions
  try {
    // Find reviewers with 'payments.approve' permission in the same organization
    const reviewers = await userService.getUsersByPermission('payments.approve', relief.organizationId, relief.id);

    if (reviewers && reviewers.length > 0) {
      const emailService = require('./email.service');
      const notificationService = require('./notification.service');

      // Prepare notification content and URL
      const notificationContent = `Payment approval has been requested for relief intervention "${relief.title}". Please review and approve the payment request.`;
      const notificationUrl = `/reliefs/${relief.id}`;
      const metadata = { paymentApprovalId: paymentApproval.id };

      // Create notifications and send emails
      const notificationPromises = reviewers.map(async (user) => {
        // Create in-app notification
        await notificationService.sendNotification(user.id, notificationContent, notificationUrl, metadata);

        // Send email notification
        return emailService.sendTemplatedEmail(user.email, 'Payment_Approval_Requested', {
          firstName: user.firstName,
          reliefTitle: relief.title,
          reason: body.reason || 'No reason provided',
        });
      });

      // Fire and forget - don't await email/notification sending
      Promise.all(notificationPromises).catch((error) => {
        logger.error('Failed to send payment approval notifications in background:', error);
      });
    }
  } catch (notificationError) {
    // Log error but don't fail the payment approval request
    logger.error('Failed to initiate payment approval notifications:', notificationError);
  }

  return paymentApproval;
};

const approvePaymentApproval = async (reliefId, body, currentUser) => {
  const transaction = await sequelize.transaction();

  const { paymentApprovalId, approvedBeneficiaries } = body;
  const paymentApproval = await PaymentApproval.findByPk(paymentApprovalId, { transaction });
  if (!paymentApproval) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Payment approval not found');
  }
  if (paymentApproval.status !== 'pending') {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Payment approval is not pending');
  }
  if (paymentApproval.reliefId !== reliefId) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Payment approval does not belong to this relief');
  }

  try {
    const existingRelief = await Relief.findByPk(reliefId, {
      include: [{ model: PaymentApproval, as: 'paymentApproval' }],
      transaction
    });

    if (!existingRelief) {
      throw new ApiError(httpStatus.NOT_FOUND, 'Relief not found');
    }

    // Check if payment approval exists
    // if (!existingRelief.paymentApproval) {
    //   throw new ApiError(httpStatus.BAD_REQUEST, 'Payment approval not found for this relief');
    // }

    // // Check if relief is in the correct status
    // if (existingRelief.status !== 'awaiting-payment-approval') {
    //   throw new ApiError(httpStatus.BAD_REQUEST, `Relief is not awaiting payment approval. Current status: ${existingRelief.status}`);
    // }

    // // Check if payment approval is already processed
    // if (existingRelief.paymentApproval.status !== 'pending') {
    //   throw new ApiError(httpStatus.BAD_REQUEST, `Payment approval has already been ${existingRelief.paymentApproval.status}`);
    // }

    // // lets ensure the current user is a relief manager
    const reliefManagerRole = await Role.findOne({ where: { name: 'relief_manager' }, transaction });
    if (!reliefManagerRole) {
      throw new ApiError(httpStatus.INTERNAL_SERVER_ERROR, 'Relief manager role not configured');
    }

    const userWithRole = await User.findOne({
      where: { id: currentUser.id, organizationId: existingRelief.organizationId },
      include: [{ model: Role, as: 'roles', where: { id: reliefManagerRole.id }, through: { attributes: [] } }],
      transaction
    });

    // if (!userWithRole) {
    //   throw new ApiError(httpStatus.FORBIDDEN, 'User does not have role to approve interventions');
    // }

    const { verdict } = body;

    console.log('before approval', existingRelief.paymentApproval.approvedBy);

    if (verdict === 'approved') {
      existingRelief.status = 'can-be-paid';
      paymentApproval.status = 'approved';
      paymentApproval.reasonGivenForApprovingOrRejectingPaymentApproval = body.reason;
      paymentApproval.approvedBy = currentUser.id;
      // lets set the approved beneficiaries
      // await paymentApproval.setApprovedPaymentRequestBeneficiaries(approvedBeneficiaries);
      // Await both saves within the transaction
      await paymentApproval.save();
      console.log('after approval', existingRelief.paymentApproval.approvedBy);
      await existingRelief.save({ transaction });
    } else if (verdict === 'rejected') {
      paymentApproval.status = 'rejected';
      paymentApproval.reasonGivenForApprovingOrRejectingPaymentApproval = body.reason;
      paymentApproval.approvedBy = currentUser.id;
      existingRelief.status = 'cannot-be-paid';

      // Await both saves within the transaction
      await existingRelief.paymentApproval.save({ transaction });
      await existingRelief.save({ transaction });
    } else {
      throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid verdict');
    }

    await transaction.commit();

    // Notify requester about payment verdict (Background)
    try {
      const emailService = require('./email.service');
      const notificationService = require('./notification.service');
      const logger = require('../config/logger');

      const requester = await User.findByPk(existingRelief.paymentApproval.requestedBy);

      if (requester) {
        const notificationContent = `Your payment approval request for "${existingRelief.title}" has been ${verdict}. ${body.reason ? `Reason: ${body.reason}` : ''}`;
        const notificationUrl = `/reliefs/${existingRelief.id}`;
        const metadata = { paymentApprovalId: paymentApprovalId };

        // Fire and forget
        const notifyStakeholders = async () => {
          // 1. Notify Requester
          await notificationService.sendNotification(requester.id, notificationContent, notificationUrl, metadata);
          await emailService.sendTemplatedEmail(requester.email, 'Payment_Approval_Verdict', {
            firstName: requester.firstName,
            reliefTitle: existingRelief.title,
            verdict: verdict,
            reason: body.reason || 'No reason provided',
          });

          // 2. Notify Creator if verdict is approved (Relief Ready for Payment)
          if (verdict === 'approved') {
            const creator = await User.findByPk(existingRelief.createdBy);
            if (creator && creator.id !== requester.id) {
              const readyContent = `The relief intervention "${existingRelief.title}" is now fully approved and ready for payment initiation.`;
              await notificationService.sendNotification(creator.id, readyContent, notificationUrl, metadata);
              await emailService.sendTemplatedEmail(creator.email, 'Relief_Ready_For_Payment', {
                firstName: creator.firstName,
                reliefTitle: existingRelief.title,
              });
            }
          }
        };

        notifyStakeholders().catch((error) => {
          logger.error('Failed to send payment verdict notification in background:', error);
        });
      }
    } catch (error) {
      const logger = require('../config/logger');
      logger.error('Error initiating payment verdict notification:', error);
    }

    // Reload the relief with updated associations
    await existingRelief.reload({
      include: [{ model: PaymentApproval, as: 'paymentApproval' }]
    });

    return existingRelief;
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
};

/**
 * Fix data inconsistencies for payments that have completed/failed jobs but are still marked as pending
 * This function syncs payment status with job results
 * @param {number} reliefId - Relief ID
 * @returns {Promise<Object>} Fix results
 */
const fixPaymentDataInconsistencies = async (reliefId) => {
  const transaction = await sequelize.transaction();

  try {
    // Verify relief exists
    const relief = await Relief.findByPk(reliefId, { transaction });
    if (!relief) {
      throw new ApiError(httpStatus.NOT_FOUND, 'Relief not found');
    }

    // Get all pending payments for this relief
    const pendingPayments = await Payment.findAll({
      where: {
        reliefId,
        status: 'pending'
      },
      attributes: ['id', 'beneficiaryId', 'amount', 'status'],
      transaction,
    });

    if (pendingPayments.length === 0) {
      await transaction.rollback();
      return {
        reliefId,
        fixed: 0,
        skipped: 0,
        errors: [],
        message: 'No pending payments found for this relief',
      };
    }

    // Get queue jobs
    const [completed, failed] = await Promise.all([
      paymentProcessingQueue.getCompleted(0, 999),
      paymentProcessingQueue.getFailed(0, 999),
    ]);

    // Create a map of paymentId -> job for quick lookup
    const paymentIdToJob = new Map();

    // Process completed jobs
    completed.forEach(job => {
      if (job.data && job.data.reliefId === Number(reliefId) && job.data.paymentId) {
        paymentIdToJob.set(job.data.paymentId, { job, type: 'completed' });
      }
    });

    // Process failed jobs
    failed.forEach(job => {
      if (job.data && job.data.reliefId === Number(reliefId) && job.data.paymentId) {
        paymentIdToJob.set(job.data.paymentId, { job, type: 'failed' });
      }
    });

    const fixed = [];
    const skipped = [];
    const errors = [];

    // Process each pending payment
    for (const payment of pendingPayments) {
      const jobInfo = paymentIdToJob.get(payment.id);

      if (!jobInfo) {
        // Payment doesn't have a completed/failed job - skip it
        skipped.push({
          paymentId: payment.id,
          reason: 'No completed or failed job found in queue',
        });
        continue;
      }

      try {
        const { job, type } = jobInfo;

        if (type === 'completed') {
          // Get the job result to see the actual payment status
          let jobResult = null;
          try {
            jobResult = await job.finished();
          } catch (err) {
            logger.warn(`Could not get job result for payment ${payment.id}:`, err.message);
            // If we can't get the result, check the payment status from the job data
            // The job should have returned the payment object with updated status
          }

          // Determine the actual status
          // If job result exists and has status, use it; otherwise assume success (job completed)
          const actualStatus = jobResult?.status || 'success';

          if (actualStatus === 'success') {
            // Update payment to success
            const updateData = {
              status: 'success',
              processedAt: job.processedOn ? new Date(job.processedOn) : new Date(),
            };

            // Try to get reference and metadata from job result if available
            if (jobResult?.reference) {
              updateData.reference = jobResult.reference;
            }
            if (jobResult?.metadata) {
              updateData.metadata = jobResult.metadata;
            }

            await payment.update(updateData, { transaction });

            // Note: If job completed successfully, beneficiary balance should already be credited
            // We're only fixing the payment status here, not re-processing the payment
            // If balance wasn't credited, that's a separate issue that needs investigation

            fixed.push({
              paymentId: payment.id,
              oldStatus: 'pending',
              newStatus: 'success',
              reason: 'Job completed successfully - payment status synced with job result',
            });
          } else if (actualStatus === 'failed') {
            // Job completed but payment was marked as failed
            await payment.update({
              status: 'failed',
              processedAt: job.processedOn ? new Date(job.processedOn) : new Date(),
              failureReason: jobResult?.failureReason || 'Payment processing failed',
              ...(jobResult?.metadata && { metadata: jobResult.metadata }),
            }, { transaction });

            fixed.push({
              paymentId: payment.id,
              oldStatus: 'pending',
              newStatus: 'failed',
              reason: 'Job completed but payment failed',
            });
          }
        } else if (type === 'failed') {
          // Job failed - update payment to failed
          const failureReason = job.failedReason || 'Job processing failed';

          await payment.update({
            status: 'failed',
            processedAt: job.processedOn ? new Date(job.processedOn) : new Date(),
            failureReason: failureReason,
            retryCount: payment.retryCount + 1,
          }, { transaction });

          fixed.push({
            paymentId: payment.id,
            oldStatus: 'pending',
            newStatus: 'failed',
            reason: `Job failed: ${failureReason}`,
          });
        }
      } catch (error) {
        logger.error(`Error fixing payment ${payment.id}:`, error);
        errors.push({
          paymentId: payment.id,
          error: error.message,
        });
      }
    }

    await transaction.commit();

    return {
      reliefId,
      fixed: fixed.length,
      skipped: skipped.length,
      errors: errors.length,
      details: {
        fixed,
        skipped,
        errors,
      },
      message: `Fixed ${fixed.length} payment(s), skipped ${skipped.length}, ${errors.length} error(s)`,
    };
  } catch (error) {
    await transaction.rollback();
    logger.error(`Error fixing payment data inconsistencies for relief ${reliefId}:`, error);
    throw error;
  }
};

/**
 * Fetch all payment approvals with pagination and filtering
 * @param {Object} filter - Filter by reliefId, status, title, stateId
 * @param {Object} options - Pagination and sorting (page, paginate, sortBy, sortOrder)
 * @returns {Promise<Object>}
 */
const fetchAllPaymentApprovals = async (filter, options = {}) => {
  const cleanFilter = Object.fromEntries(
    Object.entries(filter || {}).filter(([k, v]) => k !== 'isDeleted' && v != null && v !== '')
  );
  const filterWhere = buildWhereCondition(cleanFilter, ['reliefId', 'stateId', 'status']);
  // Soft-delete: model uses isDeleted flag (not Sequelize paranoid)
  const where = {
    [Op.and]: [
      filterWhere,
      { [Op.or]: [{ isDeleted: false }, { isDeleted: null }] },
    ],
  };
  const page = parseInt(options.page, 10) || 1;
  const paginate = parseInt(options.paginate, 10) || 25;
  const { docs, pages, total } = await PaymentApproval.paginate({
    where,
    page,
    paginate,
    order: [[options.sortBy || 'createdAt', options.sortOrder || 'desc']],
    include: [
      { association: 'relief', attributes: ['id', 'title', 'status', 'amount', 'currency'] },
      { association: 'approval_state', attributes: ['id', 'name', 'code'] },
      { association: 'requester', attributes: ['id', 'firstName', 'lastName', 'email'] },
      { association: 'approver', attributes: ['id', 'firstName', 'lastName', 'email'], required: false },
    ],
  });
  return {
    paymentApprovals: docs,
    pagination: {
      limit: paginate,
      page,
      totalResults: total,
      totalPages: pages,
    },
  };
};

/**
 * Fetch a payment approval by ID
 * @param {number} paymentApprovalId
 * @returns {Promise<PaymentApproval>}
 */ 
const fetchPaymentApprovalById = async (paymentApprovalId, options = {}) => {
  const approval = await PaymentApproval.findByPk(paymentApprovalId, {
    include: [
      { association: 'relief', attributes: ['id', 'title', 'status', 'amount', 'currency', 'amountPerBenefactor'] },
      { association: 'approval_state', attributes: ['id', 'name', 'code'] },
      { association: 'requester', attributes: ['id', 'firstName', 'lastName', 'email'] },
      { association: 'approver', attributes: ['id', 'firstName', 'lastName', 'email'], required: false },
      {
        association: 'realApprovedPaymentRequestBeneficiaries',
        attributes: ['id', 'surname', 'firstName', 'otherName', 'fullName', 'accountNo', 'accountName', 'bankName', 'stateOfResidence', 'stateOfOrigin'],
        through: { attributes: [] },
        required: false,
      },
      { association: 'paymentSchedulers', attributes: ['id', 'title', 'payment_cycle', 'status'] },
    ],
  });
  if (!approval) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Payment approval not found');
  }

  // Paginate + filter paymentApprovalRequests (real beneficiaries requested for payment approval)
  const fetchType = (options.fetchType || 'partial').toLowerCase();
  const page = Math.max(1, parseInt(options.page, 10) || 1);
  const paginate = Math.min(200, Math.max(1, parseInt(options.paginate, 10) || 25));
  const offset = (page - 1) * paginate;

  const where = {};
  if (options.surname) where.surname = { [Op.like]: `%${String(options.surname).trim()}%` };
  if (options.firstName) where.firstName = { [Op.like]: `%${String(options.firstName).trim()}%` };
  if (options.otherName) where.otherName = { [Op.like]: `%${String(options.otherName).trim()}%` };
  if (options.stateOfResidence) where.stateOfResidence = { [Op.like]: `%${String(options.stateOfResidence).trim()}%` };

  const sortBy = options.sortBy || 'id';
  const sortOrder = options.sortOrder || 'asc';

  const baseQuery = {
    where,
    attributes: [
      'id',
      'surname',
      'firstName',
      'otherName',
      'fullName',
      'accountNo',
      'accountName',
      'bankName',
      'stateOfResidence',
      'stateOfOrigin',
    ],
    joinTableAttributes: [],
    order: [[sortBy, sortOrder]],
  };

  let totalRequests;
  let requestBeneficiaries;

  if (fetchType === 'full') {
    requestBeneficiaries = await approval.getRealPaymentApprovalRequests(baseQuery);
    totalRequests = requestBeneficiaries.length;
  } else {
    [totalRequests, requestBeneficiaries] = await Promise.all([
      approval.countRealPaymentApprovalRequests({ where }),
      approval.getRealPaymentApprovalRequests({
        ...baseQuery,
        limit: paginate,
        offset,
      }),
    ]);
  }

  approval.dataValues.paymentApprovalRequests = requestBeneficiaries;
  approval.dataValues.paymentApprovalRequestsPagination = {
    fetchType,
    limit: fetchType === 'full' ? totalRequests : paginate,
    page: fetchType === 'full' ? 1 : page,
    totalResults: totalRequests,
    totalPages: fetchType === 'full' ? 1 : Math.ceil(totalRequests / paginate),
  };

  return approval;
};

module.exports = {
  initiateReliefPayment,
  initiateCsvPendingReliefPayment,
  initiateDbPendingReliefPayment,
  listReliefPaymentInitiationJobs,
  removeReliefPaymentInitiationJob,
  clearReliefPaymentInitiationJobs,
  syncReliefPaymentsRemitaBatch,
  getPaymentStatus,
  getReliefPayments,
  retryFailedPayments,
  generateIdempotencyKey,
  checkIdempotency,
  getReliefPaymentSummary,
  requestPaymentApproval,
  approvePaymentApproval,
  fixPaymentDataInconsistencies,
  fetchAllPaymentApprovals,
  fetchPaymentApprovalById,
};