const httpStatus = require('http-status');
const catchAsync = require('../utils/catchAsync');
const { reliefPaymentSchedulerService } = require('../services');
const pick = require('../utils/pick');

/**
 * Create a payment scheduler for a relief
 * @route POST /v1/reliefs/:reliefId/payment-schedulers
 */
const createPaymentScheduler = catchAsync(async (req, res) => {
  const scheduler = await reliefPaymentSchedulerService.createPaymentScheduler(
    req.params.paymentApprovalId,
    req.body,
    req.user.id
  );
  res.status(httpStatus.CREATED).send({
    success: true,
    message: 'Payment scheduler created successfully',
    data: scheduler,
  });
});

/**
 * Fetch all payment schedulers
 * @route GET /v1/payment-schedulers
 */
const fetchAllPaymentSchedulers = catchAsync(async (req, res) => { 
  const filter = pick(req.query, ['userId', 'title', 'payment_cycle', 'createdAt', 'updatedAt', 'reliefId']);
  const options = pick(req.query, ['page', 'paginate', 'sortBy', 'sortOrder']);
  const result = await reliefPaymentSchedulerService.fetchAllPaymentSchedulers(filter, options);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Payment schedulers fetched successfully',
    data: result,
  });
});

/**
 * Fetch a payment scheduler by ID
 * @route GET /v1/payment-schedulers/:schedulerId
 */
const fetchPaymentSchedulerById = catchAsync(async (req, res) => {
  const scheduler = await reliefPaymentSchedulerService.fetchPaymentSchedulerById(req.params.schedulerId);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Payment scheduler fetched successfully',
    data: scheduler,
  });
});

/**
 * Track scheduler view and increment viewCount
 * @route POST /v1/reliefs/payment-schedulers/:schedulerId/view
 */
const trackPaymentSchedulerView = catchAsync(async (req, res) => {
  const scheduler = await reliefPaymentSchedulerService.trackPaymentSchedulerView(req.params.schedulerId);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Payment scheduler view tracked successfully',
    data: scheduler,
  });
});

/**
 * Update a payment scheduler
 * @route PATCH /v1/reliefs/payment-schedulers/:schedulerId
 */
const updatePaymentScheduler = catchAsync(async (req, res) => {
  const scheduler = await reliefPaymentSchedulerService.updatePaymentScheduler(req.params.schedulerId, req.body);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Payment scheduler updated successfully',
    data: scheduler,
  });
});

/**
 * Submit a payment scheduler for review
 * @route POST /v1/reliefs/payment-schedulers/:schedulerId/submit
 */
const submitPaymentScheduler = catchAsync(async (req, res) => {
  const scheduler = await reliefPaymentSchedulerService.submitPaymentScheduler(req.params.schedulerId);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Payment scheduler submitted for review successfully',
    data: scheduler,
  });
});

/**
 * Review a payment scheduler (approve or reject)
 * @route POST /v1/reliefs/payment-schedulers/:schedulerId/review
 */
const reviewPaymentScheduler = catchAsync(async (req, res) => {
  const scheduler = await reliefPaymentSchedulerService.reviewPaymentScheduler(
    req.params.schedulerId,
    req.body,
    req.user.id
  );
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Payment scheduler reviewed successfully',
    data: scheduler,
  });
});

/**
 * List schedulers marked initiated but NewPayment coverage < real_relief_request_payments; optionally clear flag.
 * @route POST /v1/reliefs/payment-schedulers/initiation-mismatches
 */
const resetPaymentSchedulerInitiationMismatches = catchAsync(async (req, res) => {
  const apply = req.body.reset !== false;
  const data = await reliefPaymentSchedulerService.resetPaymentSchedulerInitiationMismatches({ apply });
  res.status(httpStatus.OK).send({
    success: true,
    message: apply
      ? `Found ${data.mismatches.length} mismatch row(s); cleared hasPaymentInitialised on ${data.schedulerIds.length} scheduler(s); removed ${data.bullJobsRemoved || 0} stale payment-initiation job(s) from Redis.`
      : `Found ${data.mismatches.length} mismatch row(s) (dry run; no updates).`,
    data,
  });
});

module.exports = {
  createPaymentScheduler,
  fetchAllPaymentSchedulers,
  fetchPaymentSchedulerById,
  trackPaymentSchedulerView,
  updatePaymentScheduler,
  submitPaymentScheduler,
  reviewPaymentScheduler,
  resetPaymentSchedulerInitiationMismatches,
};

