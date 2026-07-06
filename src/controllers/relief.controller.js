const httpStatus = require('http-status');
const ApiError = require('../utils/ApiError');
const catchAsync = require('../utils/catchAsync');
const { reliefService, paymentService, reviewService } = require('../services');
const pick = require('../utils/pick');

const fetchAllReliefConstants = catchAsync(async (req, res) => {
  const filter = pick(req.query, ['name', 'class', 'createdAt', 'updatedAt']);
  const options = pick(req.query, ['page', 'paginate', 'sortBy', 'sortOrder']);
  const reliefConstants = await reliefService.fetchAllReliefConstant(filter, options);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Relief Constants fetched successfully',
    data: reliefConstants,
  });
});

const fetchAllReliefs = catchAsync(async (req, res) => {
  const filter = pick(req.query, ['title', 'status', 'paymentMethod', 'paymentCycle', 'paymentType', 'currency', 'amountPerBenefactor', 'organizationId', 'createdAt', 'updatedAt']);
  const options = pick(req.query, ['page', 'paginate', 'sortBy', 'sortOrder']);
  const reliefs = await reliefService.fetchAllReliefs(filter, options);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Reliefs fetched successfully',
    data: reliefs,
  });
}); 

const fetchMyReliefs = catchAsync(async (req, res) => {
  const filter = pick(req.query, ['title', 'status', 'paymentMethod', 'paymentCycle', 'paymentType', 'currency', 'amountPerBenefactor', 'createdAt', 'updatedAt']);
  const options = pick(req.query, ['page', 'paginate', 'sortBy', 'sortOrder']);
  const reliefs = await reliefService.fetchMyReliefs(req.user, filter, options);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'My reliefs fetched successfully',
    data: reliefs,
  });
});

const fetchReliefById = catchAsync(async (req, res) => {
  const relief = await reliefService.fetchReliefById(req.params.reliefId);
  if (!relief) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Relief not found');
  }
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Relief fetched successfully',
    data: relief,
  });
});

const createRelief = catchAsync(async (req, res) => {
  const relief = await reliefService.createRelief(req.body, req.user);
  res.status(httpStatus.CREATED).send({
    success: true,
    message: 'Relief created successfully',
    data: relief,
  });
});

const updateReliefById = catchAsync(async (req, res) => {
  await reliefService.updateReliefById(req.params.reliefId, req.body);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Relief updated successfully',
  });
});

const deleteReliefById = catchAsync(async (req, res) => {
  await reliefService.deleteReliefById(req.params.reliefId);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Relief deleted successfully',
  });
});

const submitRelief = catchAsync(async (req, res) => {
  const relief = await reliefService.submitRelief(req.params.reliefId);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Relief submitted for review successfully',
    data: relief,
  });
});


const trackReliefInterventions = catchAsync(async (req, res) => {
  const filter = pick(req.query, ['title', 'status', 'paymentMethod', 'isComplete', 'needsAttention', 'urgency']);
  const options = pick(req.query, ['page', 'paginate', 'sortBy', 'sortOrder']);
  const trackingData = await reliefService.trackReliefInterventions(req.user.id, filter, options);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Your relief tracking data fetched successfully',
    data: trackingData,
  });
});

const getUserIncompleteInterventions = catchAsync(async (req, res) => {
  const filter = pick(req.query, ['title', 'status', 'urgency']);
  const options = pick(req.query, ['page', 'paginate', 'sortBy', 'sortOrder']);
  const trackingData = await reliefService.getUserIncompleteInterventions(req.user.id, filter, options);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Your incomplete interventions fetched successfully',
    data: trackingData,
  });
});

const fetchReliefSponsorWithReliefs = catchAsync(async (req, res) => {
  const sponsor = await reliefService.fetchReliefSponsorWithReliefs(req.params.sponsorId);
  if (!sponsor) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Relief sponsor not found');
  }
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Relief sponsor with reliefs fetched successfully',
    data: sponsor,
  });
});

const fetchAllReliefSponsorsWithReliefs = catchAsync(async (req, res) => {
  const filter = pick(req.query, ['title']); // Add any filterable fields
  const options = pick(req.query, ['page', 'paginate', 'sortBy', 'sortOrder']);
  const sponsors = await reliefService.fetchAllReliefSponsorsWithReliefs(filter, options);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Relief sponsors with reliefs fetched successfully',
    data: sponsors,
  });
});

const donateToRelief = catchAsync(async (req, res) => {
  const donation = await reliefService.donateToRelief(req.params.reliefId, req.body);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Donation successful',
    data: donation,
  });
});

const expandRelief = catchAsync(async (req, res) => {
  const relief = await reliefService.expandRelief(req.params.reliefId, req.body, req.user.id);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Relief expanded successfully',
    data: relief,
  });
});

const fetchAllReliefExpansions = catchAsync(async (req, res) => {
  const filter = pick(req.query, ['status', 'reliefId', 'createdAt']);
  const options = pick(req.query, ['page', 'paginate', 'sortBy', 'sortOrder']);
  const expansions = await reliefService.fetchAllReliefExpansions(filter, options);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Relief expansions fetched successfully',
    data: expansions,
  });
});

const fetchReliefExpansionById = catchAsync(async (req, res) => {
  const expansion = await reliefService.fetchReliefExpansionById(req.params.expansionId);
  if (!expansion) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Relief expansion not found');
  }
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Relief expansion fetched successfully',
    data: expansion,
  });
});

const reviewReliefExpansion = catchAsync(async (req, res) => {
  const { verdict, reasonForRejection } = req.body;
  const expansion = await reliefService.reviewReliefExpansion(
    req.params.expansionId,
    verdict,
    reasonForRejection,
    req.user.id
  );

  const message = verdict === 'accept'
    ? 'Relief expansion approved successfully'
    : 'Relief expansion rejected successfully';

  res.status(httpStatus.OK).send({
    success: true,
    message,
    data: expansion,
  });
});

const suspendRelief = catchAsync(async (req, res) => {
  const relief = await reliefService.suspendRelief(req.body, req.user);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Relief suspended successfully',
    data: relief,
  });
});

const approveRelief = catchAsync(async (req, res) => {
  const relief = await reliefService.approveRelief(req.params.reliefId, req.body, req.user.id);
  const message = req.body.verdict === 'approved'
    ? 'Relief intervention approved successfully'
    : 'Relief intervention rejected successfully';

  res.status(httpStatus.OK).send({
    success: true,
    message,
    data: relief,
  });
});

const adminReviewRelief = catchAsync(async (req, res) => {
  const review = await reviewService.createAdminReview(
    req.params.reliefId,
    req.body,
    req.user.id
  );
  const message = req.body.verdict === 'approved'
    ? 'Relief intervention approved by admin successfully'
    : 'Relief intervention rejected by admin successfully';

  res.status(httpStatus.CREATED).send({
    success: true,
    message,
    data: review,
  });
});

const requestPaymentApproval = catchAsync(async (req, res) => {
  const paymentApproval = await paymentService.requestPaymentApproval(req.params.reliefId, req.body, req.user);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Payment approval requested successfully',
    data: paymentApproval,
  });
});

const approvePaymentApproval = catchAsync(async (req, res) => {
  const paymentApproval = await paymentService.approvePaymentApproval(req.params.reliefId, req.body, req.user);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Payment approval approved or rejected successfully',
    data: paymentApproval,
  });
});

const accountantReviewPaymentScheduler = catchAsync(async (req, res) => {
  const review = await reliefService.accountantReviewPaymentScheduler(req.params.schedulerId, req.user.id, req.body);
  res.status(httpStatus.CREATED).send({
    success: true,
    message: 'Accountant review submitted successfully',
    data: review,
  });
});

const auditorReviewPaymentScheduler = catchAsync(async (req, res) => {
  const review = await reliefService.auditorReviewPaymentScheduler(req.params.schedulerId, req.user.id, req.body);
  res.status(httpStatus.CREATED).send({
    success: true,
    message: 'Auditor review submitted successfully',
    data: review,
  });
});

const addBeneficiariesToRelief = catchAsync(async (req, res) => {
  const result = await reliefService.addBeneficiariesToRelief(req.params.reliefId, req.body.beneficiaryIds);
  res.status(httpStatus.OK).send({
    success: true,
    message: `Successfully added ${result.newlyLinked} beneficiary(ies) to relief. ${result.alreadyLinked} were already linked.`,
    data: result,
  });
});

const getReliefBeneficiaries = catchAsync(async (req, res) => {
  const filter = pick(req.query, [
    'q',
    'beneficiaryId',
    'fullName',
    'telephoneNo',
    'bankName',
    'accountNo',
    'legacyId',
    'nin',
    'bvn',
    'sex',
    'hasBeenVerified',
    'stateOfOrigin',
    'stateOfResidence',
    'ward',
    'community',
    'register',
    'fetchType',
    'payment_cycle',
    'isDueForPayment',
    'tag',
  ]);
  const options = pick(req.query, ['page', 'paginate', 'sortBy', 'sortOrder']);
  const result = await reliefService.getReliefBeneficiaries(req.params.reliefId, filter, options);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Relief beneficiaries fetched successfully',
    data: result,
  });
});

module.exports = {
  requestPaymentApproval,
  approvePaymentApproval,
  fetchAllReliefs,
  fetchMyReliefs,
  fetchReliefById,
  createRelief,
  updateReliefById,
  deleteReliefById,
  submitRelief,
  trackReliefInterventions,
  getUserIncompleteInterventions,
  fetchReliefSponsorWithReliefs,
  fetchAllReliefSponsorsWithReliefs,
  fetchAllReliefConstants,
  donateToRelief,
  expandRelief,
  fetchAllReliefExpansions,
  fetchReliefExpansionById,
  reviewReliefExpansion,
  suspendRelief,
  addBeneficiariesToRelief,
  getReliefBeneficiaries,
  approveRelief,
  adminReviewRelief,
  accountantReviewPaymentScheduler,
  auditorReviewPaymentScheduler,
};
