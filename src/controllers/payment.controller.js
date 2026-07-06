const httpStatus = require('http-status');
const catchAsync = require('../utils/catchAsync');
const { paymentService, remitaService } = require('../services');
const pick = require('../utils/pick');
const logger = require('../config/logger');

/**
 * Initiate payment for a relief scheduler
 */
const initiateReliefPayment = catchAsync(async (req, res) => {
  const { schedulerId, chunkSize } = req.body;
  const reliefId = req.params.reliefId;
  logger.info(
    `[initiateReliefPayment] HTTP_ACCEPT reliefId=${reliefId} schedulerId=${schedulerId} userId=${req.user.id}`
  );
  const result = await paymentService.initiateReliefPayment(reliefId, schedulerId, req.user.id, {
    chunkSize,
  });
  logger.info(
    `[initiateReliefPayment] HTTP_OK reliefId=${reliefId} schedulerId=${schedulerId} bullJobId=${result.job && result.job.id} jobState=${result.job && result.job.state}`
  );
  res.status(httpStatus.ACCEPTED).send({
    success: true,
    message: 'Payment processing initiated successfully',
    data: result,
  });
});

/**
 * TEMP: Initiate from CSV pending list (schedulerId + state), same Remita flow as initiate.
 */
const initiateCsvPendingReliefPayment = catchAsync(async (req, res) => {
  const { schedulerId, state, csvPath, chunkSize } = req.body;
  const reliefId = req.params.reliefId;
  logger.info(
    `[initiateCsvPendingReliefPayment] HTTP_ACCEPT reliefId=${reliefId} schedulerId=${schedulerId} state=${state} userId=${req.user.id}`
  );
  const result = await paymentService.initiateCsvPendingReliefPayment(reliefId, schedulerId, state, req.user.id, {
    csvPath,
    chunkSize,
  });
  res.status(httpStatus.ACCEPTED).send({
    success: true,
    message: result.message || 'CSV pending payment initiation queued',
    data: result,
  });
});

/**
 * Initiate from DB: approval beneficiaries for state minus existing new_payments.
 */
const initiateDbPendingReliefPayment = catchAsync(async (req, res) => {
  const { schedulerId, state, stateId, paymentCycle, chunkSize } = req.body;
  const reliefId = req.params.reliefId;
  const result = await paymentService.initiateDbPendingReliefPayment(reliefId, schedulerId, req.user.id, {
    state,
    stateId,
    paymentCycle,
    chunkSize,
  });
  res.status(httpStatus.ACCEPTED).send({
    success: true,
    message: result.message,
    data: result,
  });
});

/**
 * GET /reliefs/:reliefId/payments/initiation-jobs — Bull jobs for payment initiation (same queue as POST initiate).
 */
const listReliefPaymentInitiationJobs = catchAsync(async (req, res) => {
  const options = pick(req.query, ['limit', 'schedulerId', 'states']);
  const result = await paymentService.listReliefPaymentInitiationJobs(req.params.reliefId, options);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Payment initiation jobs retrieved',
    data: result,
  });
});

/**
 * DELETE .../initiation-jobs/:bullJobId — remove one payment-initiation Bull job for this relief (Redis).
 */
const removeReliefPaymentInitiationJob = catchAsync(async (req, res) => {
  const result = await paymentService.removeReliefPaymentInitiationJob(req.params.reliefId, req.params.bullJobId);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Payment initiation job removed from queue',
    data: result,
  });
});

/**
 * POST .../initiation-jobs/clear — bulk-remove matching initiation jobs (capped per request).
 */
const clearReliefPaymentInitiationJobs = catchAsync(async (req, res) => {
  const options = pick(req.body, ['states', 'schedulerId', 'maxRemovals']);
  const result = await paymentService.clearReliefPaymentInitiationJobs(req.params.reliefId, options);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Payment initiation jobs cleared from queue',
    data: result,
  });
});

/**
 * Get payment status for a relief scheduler (transactions for that scheduler)
 */
const getPaymentStatus = catchAsync(async (req, res) => {
  const { reliefId, schedulerId } = req.params;
  const status = await paymentService.getPaymentStatus(reliefId, schedulerId);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Payment status retrieved successfully',
    data: status,
  });
});

/**
 * Get payments for a relief with pagination
 */
const getReliefPayments = catchAsync(async (req, res) => {
  const filter = pick(req.query, [
    'status',
    'schedulerId',
    // Backward-compatible alias (not documented)
    'reliefSchedulerId',
    'stateId',
    'beneficiaryId',
    'payment_cycle',
    'paymentIdentifier',
    'batchRef',
  ]);
  const options = pick(req.query, ['page', 'paginate', 'sortBy', 'sortOrder']);
  const result = await paymentService.getReliefPayments(req.params.reliefId, { ...filter, ...options });
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Payment status retrieved successfully',
    data: result,
  });
});

/**
 * POST /reliefs/:reliefId/payments/batches/remita-sync — sync NewPayment rows for one batch from Remita (not run on list).
 */
const syncReliefPaymentsRemitaBatch = catchAsync(async (req, res) => {
  const { batchRef, reconcileFailed } = req.body;
  const result = await paymentService.syncReliefPaymentsRemitaBatch(req.params.reliefId, batchRef, {
    reconcileFailed: !!reconcileFailed,
  });
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Remita batch sync completed',
    data: result,
  });
});

/**
 * Retry failed payments for a relief
 */
const retryFailedPayments = catchAsync(async (req, res) => {
  const result = await paymentService.retryFailedPayments(req.params.reliefId);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Failed payments queued for retry',
    data: result,
  });
});

/**
 * Get Remita bulk transaction detail - all individual transactions in a batch
 * GET /reliefs/payments/remita-bulk-detail/:bulkReference
 */
const getRemitaBulkDetail = catchAsync(async (req, res) => {
  const { bulkReference } = req.params;
  const detail = await remitaService.getBulkTransactionDetail(bulkReference);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Remita bulk transaction detail retrieved',
    data: detail,
  });
});

/**
 * Get Remita bulk transaction status by batch reference
 * GET /reliefs/payments/remita-bulk-status/:bulkReference
 */
const getRemitaBulkStatus = catchAsync(async (req, res) => {
  const { bulkReference } = req.params;
  const status = await remitaService.queryBulkTransactionStatus(bulkReference);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Remita bulk transaction status retrieved',
    data: status,
  });
});

/**
 * Get Remita single payment detail within a bulk batch
 * GET /reliefs/payments/remita-bulk-single-detail/:bulkReference/:paymentIdentifier
 */
const getRemitaBulkSingleDetail = catchAsync(async (req, res) => {
  const { bulkReference, paymentIdentifier } = req.params;
  const detail = await remitaService.getBulkSinglePaymentDetail(bulkReference, paymentIdentifier);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Remita single payment detail retrieved',
    data: detail,
  });
});

/**
 * Test Remita bulk fund transfer with doc sample payload (no relief data)
 * POST /reliefs/payments/test-remita-bulk
 */
const testRemitaBulkTransfer = catchAsync(async (req, res) => {
  const remitaResponse = await remitaService.testBulkFundTransfer();
  res.status(httpStatus.OK).send({
    success: true,
    status: 'test_initiated',
    message: 'Remita bulk fund transfer test initiated successfully.',
    data: { remitaResponse },
  });
});

/**
 * Fix payment data inconsistencies
 * Syncs payment status with job results for payments that have completed/failed jobs but are still marked as pending
 */
const fixPaymentDataInconsistencies = catchAsync(async (req, res) => {
  const result = await paymentService.fixPaymentDataInconsistencies(req.params.reliefId);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Payment data inconsistencies fixed',
    data: result,
  });
});

/**
 * Fetch all payment approvals with pagination and filtering
 * GET /reliefs/payment-approvals
 */
const fetchAllPaymentApprovals = catchAsync(async (req, res) => {
  const filter = pick(req.query, ['reliefId', 'status', 'title', 'stateId', 'payment_cycle']);
  const options = pick(req.query, ['page', 'paginate', 'sortBy', 'sortOrder']);
  const result = await paymentService.fetchAllPaymentApprovals(filter, options);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Payment approvals fetched successfully',
    data: result,
  });
});

/**
 * Fetch a payment approval by ID
 * GET /reliefs/payment-approvals/:paymentApprovalId
 */
const fetchPaymentApprovalById = catchAsync(async (req, res) => {
  const filter = pick(req.query, ['surname', 'firstName', 'otherName', 'stateOfResidence', 'fetchType']);
  const options = pick(req.query, ['page', 'paginate', 'sortBy', 'sortOrder']);
  const approval = await paymentService.fetchPaymentApprovalById(req.params.paymentApprovalId, { ...filter, ...options });
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Payment approval fetched successfully',
    data: approval,
  });
});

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
  testRemitaBulkTransfer,
  getRemitaBulkStatus,
  getRemitaBulkDetail,
  getRemitaBulkSingleDetail,
  fixPaymentDataInconsistencies,
  fetchAllPaymentApprovals,
  fetchPaymentApprovalById,
};