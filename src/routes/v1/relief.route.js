const express = require('express');
const auth = require('../../middlewares/auth');
const validate = require('../../middlewares/validate');
const { reliefValidation, reliefRoleValidation } = require('../../validations');
const { reliefController, reliefMemberController, reliefSettingController, reliefRoleController, reliefDashboardController, paymentController, reliefPaymentSchedulerController } = require('../../controllers');
const authRelief = require('../../middlewares/authRelief');

const router = express.Router();

router
  .route('/')
  .get(auth(), validate(reliefValidation.fetchAllReliefs), reliefController.fetchAllReliefs)
  .post(auth(), validate(reliefValidation.createRelief), reliefController.createRelief);

router.route('/constants').get(validate(reliefValidation.fetchAllReliefConstant), reliefController.fetchAllReliefConstants);
router.route('/suspend').post(auth(), validate(reliefValidation.suspendRelief), reliefController.suspendRelief);

// Relief Expansion Management   
router.route('/expansions').get(auth(), validate(reliefValidation.fetchAllReliefExpansions), reliefController.fetchAllReliefExpansions);
router.route('/expansions/:expansionId').get(auth(), validate(reliefValidation.fetchReliefExpansionById), reliefController.fetchReliefExpansionById);
router.route('/expansions/:expansionId/review').post(auth(), validate(reliefValidation.reviewReliefExpansion), reliefController.reviewReliefExpansion);

router.route('/my-reliefs').get(auth(), validate(reliefValidation.fetchMyReliefs), reliefController.fetchMyReliefs);

// Payment Management
router.route('/payments/test-remita-bulk').post(auth(), paymentController.testRemitaBulkTransfer);
router.route('/payments/remita-bulk-status/:bulkReference').get(auth(), paymentController.getRemitaBulkStatus);
router.route('/payments/remita-bulk-detail/:bulkReference').get(auth(), paymentController.getRemitaBulkDetail);
router.route('/payments/remita-bulk-single-detail/:bulkReference/:paymentIdentifier').get(auth(), paymentController.getRemitaBulkSingleDetail);
router.route('/:reliefId/payments/initiate').post(auth(), validate(reliefValidation.initiateReliefPayment), paymentController.initiateReliefPayment);
router
  .route('/:reliefId/payments/initiate-csv-pending')
  .post(auth(), validate(reliefValidation.initiateCsvPendingReliefPayment), paymentController.initiateCsvPendingReliefPayment);
router
  .route('/:reliefId/payments/initiate-db-pending')
  .post(auth(), validate(reliefValidation.initiateDbPendingReliefPayment), paymentController.initiateDbPendingReliefPayment);
router
  .route('/:reliefId/payments/initiation-jobs/clear')
  .post(auth(), validate(reliefValidation.clearReliefPaymentInitiationJobs), paymentController.clearReliefPaymentInitiationJobs);
router
  .route('/:reliefId/payments/initiation-jobs/:bullJobId')
  .delete(auth(), validate(reliefValidation.removeReliefPaymentInitiationJob), paymentController.removeReliefPaymentInitiationJob);
router
  .route('/:reliefId/payments/initiation-jobs')
  .get(auth(), validate(reliefValidation.listReliefPaymentInitiationJobs), paymentController.listReliefPaymentInitiationJobs);
router
  .route('/:reliefId/payments/batches/remita-sync')
  .post(auth(), validate(reliefValidation.syncReliefPaymentsRemitaBatch), paymentController.syncReliefPaymentsRemitaBatch);
router.route('/:reliefId/payments/:schedulerId/status').get(auth(), validate(reliefValidation.getPaymentStatus), paymentController.getPaymentStatus);
router.route('/:reliefId/payments/fix-inconsistencies').post(auth(), paymentController.fixPaymentDataInconsistencies);
router.route('/:reliefId/payments').get(auth(), validate(reliefValidation.getReliefPayments), paymentController.getReliefPayments);
router.route('/:reliefId/payments/retry').post(auth(), paymentController.retryFailedPayments);
router.route('/:reliefId/payments/request').post(auth(), validate(reliefValidation.requestPaymentApproval), reliefController.requestPaymentApproval);
router.route('/:reliefId/payments/approve').post(auth(), validate(reliefValidation.approvePaymentApproval), reliefController.approvePaymentApproval);

// Admin Review Management
router.route('/:reliefId/admin/review').post(auth(), validate(reliefValidation.adminReviewRelief), reliefController.adminReviewRelief);

// Payment Scheduler Management
router.route('/payment-approvals').get(auth(), validate(reliefValidation.fetchAllPaymentApprovals), paymentController.fetchAllPaymentApprovals);
router.route('/payment-approvals/:paymentApprovalId').get(auth(), validate(reliefValidation.fetchPaymentApprovalById), paymentController.fetchPaymentApprovalById);
router.route('/payment-schedulers').get(auth(), validate(reliefValidation.fetchAllPaymentSchedulers), reliefPaymentSchedulerController.fetchAllPaymentSchedulers);
router
  .route('/payment-schedulers/initiation-mismatches')
  .post(
    auth(),
    validate(reliefValidation.resetPaymentSchedulerInitiationMismatches),
    reliefPaymentSchedulerController.resetPaymentSchedulerInitiationMismatches
  );
router.route('/payment-schedulers/:schedulerId/submit').post(auth(), validate(reliefValidation.submitPaymentScheduler), reliefPaymentSchedulerController.submitPaymentScheduler);
router.route('/payment-schedulers/:schedulerId/review').post(auth(), validate(reliefValidation.reviewPaymentScheduler), reliefPaymentSchedulerController.reviewPaymentScheduler);
router.route('/payment-schedulers/:schedulerId/view').post(auth(), validate(reliefValidation.trackPaymentSchedulerView), reliefPaymentSchedulerController.trackPaymentSchedulerView);
router
  .route('/payment-schedulers/:schedulerId/accountant-review')
  .post(auth(), validate(reliefValidation.accountantReviewPaymentScheduler), reliefController.accountantReviewPaymentScheduler);
router
  .route('/payment-schedulers/:schedulerId/auditor-review')
  .post(auth(), validate(reliefValidation.auditorReviewPaymentScheduler), reliefController.auditorReviewPaymentScheduler);
router.route('/payment-schedulers/:schedulerId')
  .get(auth(), validate(reliefValidation.fetchPaymentSchedulerById), reliefPaymentSchedulerController.fetchPaymentSchedulerById)
  .patch(auth(), validate(reliefValidation.updatePaymentScheduler), reliefPaymentSchedulerController.updatePaymentScheduler); 
router.route('/payment-approvals/:paymentApprovalId/payment-schedulers').post(auth(), validate(reliefValidation.createPaymentScheduler), reliefPaymentSchedulerController.createPaymentScheduler);

router
  .route('/:reliefId/beneficiaries')
  .get(auth(), validate(reliefValidation.getReliefBeneficiaries), reliefController.getReliefBeneficiaries)
  .post(auth(), validate(reliefValidation.addBeneficiariesToRelief), reliefController.addBeneficiariesToRelief);

router.route('/:reliefId/submit').post(auth(), validate(reliefValidation.submitRelief), reliefController.submitRelief);
router.route('/:reliefId/approve').post(auth(), validate(reliefValidation.approveRelief), reliefController.approveRelief);

router.route('/:reliefId/expand').patch(auth(), validate(reliefValidation.expandRelief), reliefController.expandRelief);

router.route('/:reliefId/donate').post(auth(), validate(reliefValidation.donateToRelief), reliefController.donateToRelief);

router
  .route('/track')
  .get(auth(), validate(reliefValidation.trackReliefInterventions), reliefController.trackReliefInterventions);

router
  .route('/my-incomplete')
  .get(auth(), validate(reliefValidation.getUserIncompleteInterventions), reliefController.getUserIncompleteInterventions);

// Relief Role Management
router
  .route('/:reliefId/roles')
  .post(auth(), validate(reliefRoleValidation.createReliefRole), reliefRoleController.createReliefRole)
  .get(auth(), validate(reliefRoleValidation.getReliefRoles), reliefRoleController.getReliefRoles);

router
  .route('/:reliefId/roles/:roleId')
  .get(auth(), validate(reliefRoleValidation.getReliefRole), reliefRoleController.getReliefRole)
  .patch(auth(), validate(reliefRoleValidation.updateReliefRole), reliefRoleController.updateReliefRole)
  .delete(auth(), validate(reliefRoleValidation.deleteReliefRole), reliefRoleController.deleteReliefRole);

router.route('/roles').get(auth(), reliefMemberController.getReliefRoles);

// Routes for getting sponsors with their reliefs
router.route('/sponsors/:sponsorId/reliefs').get(reliefController.fetchReliefSponsorWithReliefs);

router.route('/sponsors/reliefs').get(reliefController.fetchAllReliefSponsorsWithReliefs);

router
  .route('/:reliefId')
  .get(auth(), validate(reliefValidation.fetchReliefById), reliefController.fetchReliefById)
  .patch(auth(), validate(reliefValidation.updateReliefById), reliefController.updateReliefById)
  .delete(auth(), validate(reliefValidation.deleteReliefById), reliefController.deleteReliefById);

router.route('/:reliefId/dashboard').get(auth(), validate(reliefValidation.getReliefDashboard), reliefDashboardController.getReliefDashboardStats);

// Relief Members
router
  .route('/:reliefId/members')
  .post(auth(), validate(reliefValidation.addMemberToRelief), reliefMemberController.addMemberToRelief)
  .get(auth(), validate(reliefValidation.getReliefMembers), reliefMemberController.getReliefMembers);

router
  .route('/:reliefId/members/:userId')
  .patch(auth(), validate(reliefValidation.updateMemberRole), reliefMemberController.updateMemberRole)
  .delete(auth(), validate(reliefValidation.removeMemberFromRelief), reliefMemberController.removeMemberFromRelief);

// Relief Settings
// router
//   .route('/:reliefId/settings')
//   .get(auth(), authRelief('view_relief_settings'), validate(reliefValidation.getReliefSettings), reliefSettingController.getReliefSettings)
//   .patch(auth(), authRelief('manage_relief_settings'), validate(reliefValidation.updateReliefSettings), reliefSettingController.updateReliefSettings);

module.exports = router;

/**
 * @swagger
 * /reliefs/payment-approvals:
 *   get:
 *     summary: Get all payment approvals
 *     description: Fetches all payment approvals with pagination and filtering by reliefId, status, title, stateId.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: reliefId
 *         schema:
 *           type: integer
 *         description: Filter by relief ID
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [pending, approved, rejected]
 *         description: Filter by approval status
 *       - in: query
 *         name: title
 *         schema:
 *           type: string
 *         description: Filter by title (partial match)
 *       - in: query
 *         name: stateId
 *         schema:
 *           type: integer
 *         description: Filter by state ID
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *         description: Page number
 *       - in: query
 *         name: paginate
 *         schema:
 *           type: integer
 *           minimum: 1
 *         description: Items per page
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [createdAt, updatedAt, title, status]
 *         description: Sort field
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *         description: Sort order
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Payment approvals fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     paymentApprovals:
 *                       type: array
 *                       items:
 *                         type: object
 *                     pagination:
 *                       type: object
 *                       properties:
 *                         limit:
 *                           type: integer
 *                         page:
 *                           type: integer
 *                         totalResults:
 *                           type: integer
 *                         totalPages:
 *                           type: integer
 *
 * /reliefs/payment-approvals/{paymentApprovalId}:
 *   get:
 *     summary: Get payment approval by ID
 *     description: Fetches a payment approval by ID with relief, state, requester, beneficiaries, and schedulers. Supports pagination and filtering for the requested beneficiaries list (paymentApprovalRequests).
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: paymentApprovalId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Payment approval ID
 *       - in: query
 *         name: surname
 *         schema:
 *           type: string
 *         description: Filter requested beneficiaries by surname (partial match)
 *       - in: query
 *         name: firstName
 *         schema:
 *           type: string
 *         description: Filter requested beneficiaries by firstName (partial match)
 *       - in: query
 *         name: otherName
 *         schema:
 *           type: string
 *         description: Filter requested beneficiaries by otherName (partial match)
 *       - in: query
 *         name: stateOfResidence
 *         schema:
 *           type: string
 *         description: Filter requested beneficiaries by stateOfResidence (partial match)
 *       - in: query
 *         name: fetchType
 *         schema:
 *           type: string
 *           enum: [partial, full]
 *         description: partial returns paginated paymentApprovalRequests; full returns all matching records at once
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *         description: Page number for requested beneficiaries
 *       - in: query
 *         name: paginate
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 200
 *         description: Items per page for requested beneficiaries
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [id, surname, firstName, otherName, fullName, stateOfResidence]
 *         description: Sort field for requested beneficiaries
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *         description: Sort order for requested beneficiaries
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Payment approval fetched successfully
 *                 data:
 *                   type: object
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 *
 * /reliefs/payment-approvals/{paymentApprovalId}/payment-schedulers:
 *   post:
 *     summary: Create a payment scheduler for a payment approval
 *     description: Creates a payment scheduler attached to a payment approval. Schedulers manage disbursements for specific beneficiaries in batches to comply with government policy and auditing requirements.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: paymentApprovalId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Payment approval ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               amount_budgeted_for_payment:
 *                 type: number
 *                 example: 10000
 *                 description: Scheduler budget amount (optional)
 *               description:
 *                 type: string
 *                 example: "First quarter payment for selected beneficiaries"
 *                 description: Optional description of the payment scheduler
 *     responses:
 *       "201":
 *         description: Payment scheduler created successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Payment scheduler created successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: integer
 *                     title:
 *                       type: string
 *                     description:
 *                       type: string
 *                     payment_cycle:
 *                       type: string
 *                     relief:
 *                       type: object
 *                       properties:
 *                         id:
 *                           type: integer
 *                         title:
 *                           type: string
 *                         status:
 *                           type: string
 *                         amount:
 *                           type: number
 *                         currency:
 *                           type: string
 *                     schedule_by:
 *                       type: object
 *                       properties:
 *                         id:
 *                           type: integer
 *                         firstName:
 *                           type: string
 *                         lastName:
 *                           type: string
 *                         email:
 *                           type: string
 *                     beneficiaries:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           id:
 *                             type: integer
 *                           surname:
 *                             type: string
 *                           firstName:
 *                             type: string
 *                           otherName:
 *                             type: string
 *                           fullName:
 *                             type: string
 *                           accountNo:
 *                             type: string
 *                           accountName:
 *                             type: string
 *                           bankName:
 *                             type: string
 *       "400":
 *         $ref: '#/components/responses/BadRequest'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 */

/**
 * @swagger
 * /reliefs/{reliefId}/admin/review:
 *   post:
 *     summary: Admin review of a relief intervention
 *     description: Allows an admin to review and approve or reject a relief intervention. This updates the relief's ncto_approval_status and creates a review record with type 'external'.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Relief intervention ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - verdict
 *             properties:
 *               verdict:
 *                 type: string
 *                 enum: [approved, rejected]
 *                 example: approved
 *                 description: Review verdict - approved or rejected
 *               reason:
 *                 type: string
 *                 example: "All criteria met and budget verified."
 *                 description: Reason for the verdict (required if verdict is 'rejected', optional if 'approved')
 *     responses:
 *       "201":
 *         description: Relief intervention reviewed successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Relief intervention approved by admin successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: integer
 *                     verdict:
 *                       type: string
 *                       enum: [approved, rejected]
 *                     type:
 *                       type: string
 *                       enum: [external]
 *                       description: Review type - always 'external' for admin reviews
 *                     reason:
 *                       type: string
 *                     userId:
 *                       type: integer
 *                     reliefId:
 *                       type: integer
 *                     createdAt:
 *                       type: string
 *                       format: date-time
 *                     updatedAt:
 *                       type: string
 *                       format: date-time
 *       "400":
 *         $ref: '#/components/responses/BadRequest'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 */

/**
 * @swagger
 * /reliefs/payment-schedulers:
 *   get:
 *     summary: Get all payment schedulers
 *     description: Fetches all payment schedulers with optional filtering by reliefId, userId, title, and payment_cycle. Supports pagination and sorting.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: reliefId
 *         schema:
 *           type: integer
 *         description: Filter by relief ID
 *       - in: query
 *         name: userId
 *         schema:
 *           type: integer
 *         description: Filter by user ID (who created the scheduler)
 *       - in: query
 *         name: title
 *         schema:
 *           type: string
 *         description: Filter by scheduler title
 *       - in: query
 *         name: payment_cycle
 *         schema:
 *           type: integer
 *         description: Filter by payment cycle number
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *         description: Page number
 *       - in: query
 *         name: paginate
 *         schema:
 *           type: integer
 *           minimum: 1
 *         description: Number of items per page
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [createdAt, updatedAt, title, payment_cycle]
 *           default: createdAt
 *         description: Field to sort by
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *           default: desc
 *         description: Sort order
 *     responses:
 *       "200":
 *         description: Payment schedulers fetched successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Payment schedulers fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     schedulers:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           id:
 *                             type: integer
 *                           title:
 *                             type: string
 *                           description:
 *                             type: string
 *                           payment_cycle:
 *                             type: integer
 *                           relief:
 *                             type: object
 *                             properties:
 *                               id:
 *                                 type: integer
 *                               title:
 *                                 type: string
 *                               status:
 *                                 type: string
 *                               amount:
 *                                 type: number
 *                               currency:
 *                                 type: string
 *                           schedule_by:
 *                             type: object
 *                             properties:
 *                               id:
 *                                 type: integer
 *                               firstName:
 *                                 type: string
 *                               lastName:
 *                                 type: string
 *                               email:
 *                                 type: string
 *                           beneficiaries:
 *                             type: array
 *                             items:
 *                               type: object
 *                               properties:
 *                                 id:
 *                                   type: integer
 *                                 surname:
 *                                   type: string
 *                                 firstName:
 *                                   type: string
 *                                 otherName:
 *                                   type: string
 *                                 fullName:
 *                                   type: string
 *                                 accountNo:
 *                                   type: string
 *                                 accountName:
 *                                   type: string
 *                                 bankName:
 *                                   type: string
 *                     pagination:
 *                       type: object
 *                       properties:
 *                         limit:
 *                           type: integer
 *                         page:
 *                           type: integer
 *                         totalResults:
 *                           type: integer
 *                         totalPages:
 *                           type: integer
 */

/**
 * @swagger
 * /reliefs/payment-schedulers/initiation-mismatches:
 *   post:
 *     summary: List initiation mismatches and optionally reset stuck schedulers
 *     description: >
 *       Finds schedulers with hasPaymentInitialised=true where distinct real_relief_request_payments
 *       beneficiaries exceed distinct new_payments for the same scheduler and payment_cycle.
 *       When reset is true (default), sets hasPaymentInitialised=false for affected scheduler ids so
 *       POST .../payments/initiate can be retried. Use reset=false for a dry run only.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               reset:
 *                 type: boolean
 *                 default: true
 *                 description: If false, returns mismatches only without updating the database
 *     responses:
 *       "200":
 *         description: Mismatch report; may have cleared hasPaymentInitialised on affected schedulers
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                 data:
 *                   type: object
 *                   properties:
 *                     apply:
 *                       type: boolean
 *                     resetCount:
 *                       type: integer
 *                     hasPaymentInitialisedCleared:
 *                       type: boolean
 *                     schedulerIds:
 *                       type: array
 *                       items:
 *                         type: integer
 *                     mismatches:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           schedulerId:
 *                             type: integer
 *                           paymentCycle:
 *                             type: integer
 *                           expectedCount:
 *                             type: integer
 *                           actualCount:
 *                             type: integer
 *                           missingCount:
 *                             type: integer
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 */

/**
 * @swagger
 * /reliefs/payment-schedulers/{schedulerId}/submit:
 *   post:
 *     summary: Submit a payment scheduler for review
 *     description: Moves the scheduler to awaiting-approval status. Only allowed when status is pending or rejected. Once submitted, the scheduler cannot be edited until it is rejected.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: schedulerId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Payment scheduler ID
 *     responses:
 *       "200":
 *         description: Payment scheduler submitted for review successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Payment scheduler submitted for review successfully
 *                 data:
 *                   type: object
 *                   description: The updated payment scheduler with associations
 *       "400":
 *         $ref: '#/components/responses/BadRequest'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 */

/**
 * @swagger
 * /reliefs/payment-schedulers/{schedulerId}/view:
 *   post:
 *     summary: Track payment scheduler view
 *     description: Marks scheduler as viewed at least once and increments view count.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: schedulerId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Payment scheduler ID
 *     responses:
 *       "200":
 *         description: Payment scheduler view tracked successfully
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 */

/**
 * @swagger
 * /reliefs/payment-schedulers/{schedulerId}/review:
 *   post:
 *     summary: Review a payment scheduler
 *     description: Approve or reject a payment scheduler that is awaiting approval. Updates the scheduler status and creates a review record with type 'internal'.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: schedulerId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Payment scheduler ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - verdict
 *             properties:
 *               verdict:
 *                 type: string
 *                 enum: [approved, rejected]
 *                 example: approved
 *                 description: Review verdict - approved or rejected
 *               reason:
 *                 type: string
 *                 example: "All beneficiaries verified and documentation complete."
 *                 description: Reason for the verdict (required if verdict is 'rejected', optional if 'approved')
 *     responses:
 *       "200":
 *         description: Payment scheduler reviewed successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Payment scheduler reviewed successfully
 *                 data:
 *                   type: object
 *                   description: The updated payment scheduler with associations
 *       "400":
 *         $ref: '#/components/responses/BadRequest'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 */

/**
 * @swagger
 * /reliefs/payment-schedulers/{schedulerId}/accountant-review:
 *   post:
 *     summary: Accountant review a payment scheduler
 *     description: Creates an accountant review record for a payment scheduler.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: schedulerId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Payment scheduler ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - verdict
 *             properties:
 *               verdict:
 *                 type: string
 *                 enum: [approved, rejected]
 *               reason:
 *                 type: string
 *                 description: Required if verdict is rejected
 *     responses:
 *       "201":
 *         description: Accountant review submitted successfully
 *       "400":
 *         $ref: '#/components/responses/BadRequest'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 */

/**
 * @swagger
 * /reliefs/payment-schedulers/{schedulerId}/auditor-review:
 *   post:
 *     summary: Auditor review a payment scheduler
 *     description: Creates an auditor review record for a payment scheduler.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: schedulerId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Payment scheduler ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - verdict
 *             properties:
 *               verdict:
 *                 type: string
 *                 enum: [approved, rejected]
 *               reason:
 *                 type: string
 *                 description: Required if verdict is rejected
 *     responses:
 *       "201":
 *         description: Auditor review submitted successfully
 *       "400":
 *         $ref: '#/components/responses/BadRequest'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 */

/**
 * @swagger
 * /reliefs/payment-schedulers/{schedulerId}:
 *   get:
 *     summary: Get payment scheduler by ID
 *     description: Fetches a specific payment scheduler by its ID, including associated relief, the user who scheduled it, and all beneficiaries.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: schedulerId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Payment scheduler ID
 *     responses:
 *       "200":
 *         description: Payment scheduler fetched successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Payment scheduler fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: integer
 *                     title:
 *                       type: string
 *                     description:
 *                       type: string
 *                     payment_cycle:
 *                       type: integer
 *                     relief:
 *                       type: object
 *                       properties:
 *                         id:
 *                           type: integer
 *                         title:
 *                           type: string
 *                         status:
 *                           type: string
 *                         amount:
 *                           type: number
 *                         currency:
 *                           type: string
 *                         paymentMethod:
 *                           type: string
 *                         paymentMechanism:
 *                           type: string
 *                     schedule_by:
 *                       type: object
 *                       properties:
 *                         id:
 *                           type: integer
 *                         firstName:
 *                           type: string
 *                         lastName:
 *                           type: string
 *                         email:
 *                           type: string
 *                     beneficiaries:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           id:
 *                             type: integer
 *                           surname:
 *                             type: string
 *                           firstName:
 *                             type: string
 *                           otherName:
 *                             type: string
 *                           fullName:
 *                             type: string
 *                           accountNo:
 *                             type: string
 *                           accountName:
 *                             type: string
 *                           bankName:
 *                             type: string
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 *   patch:
 *     summary: Update payment scheduler
 *     description: Updates a payment scheduler. All fields are optional; only provided fields will be updated.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: schedulerId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Payment scheduler ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             minProperties: 1
 *             properties:
 *               title:
 *                 type: string
 *                 example: "Q2 2024 Payment Schedule"
 *               amount_budgeted_for_payment:
 *                 type: number
 *                 example: 200000
 *               description:
 *                 type: string
 *                 example: "Updated description"
 *               payment_cycle:
 *                 type: integer
 *                 minimum: 1
 *                 example: 2
 *               beneficiaries:
 *                 type: array
 *                 items:
 *                   type: integer
 *                 example: [1, 2, 3, 4, 5, 6]
 *               isDefaultDocumentation:
 *                 type: boolean
 *                 description: If true, uses relief's default documentation
 *               documentation:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     title:
 *                       type: string
 *                     description:
 *                       type: string
 *                     url:
 *                       type: string
 *     responses:
 *       "200":
 *         description: Payment scheduler updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Payment scheduler updated successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: integer
 *                     title:
 *                       type: string
 *                     description:
 *                       type: string
 *                     payment_cycle:
 *                       type: integer
 *                     relief:
 *                       type: object
 *                     schedule_by:
 *                       type: object
 *                     beneficiaries:
 *                       type: array
 *       "400":
 *         $ref: '#/components/responses/BadRequest'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 */

/**
 * @swagger
 * /reliefs/{reliefId}/dashboard:
 *   get:
 *     summary: Get intervention dashboard statistics
 *     description: Returns aggregated data for the intervention dashboard, including total disbursed, beneficiary counts, and chart data.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Relief id
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Relief dashboard statistics fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     relief:
 *                       type: object
 *                       properties:
 *                         title:
 *                           type: string
 *                         description:
 *                           type: string
 *                         status:
 *                           type: string
 *                     stats:
 *                       type: object
 *                       properties:
 *                         totalDisbursed:
 *                           type: number
 *                         totalBeneficiaries:
 *                           type: number
 *                         verifiedBeneficiaries:
 *                           type: number
 *                     charts:
 *                       type: object
 *                       properties:
 *                         disbursementByRegion:
 *                           type: array
 *                           items:
 *                             type: object
 *                             properties:
 *                               region:
 *                                 type: string
 *                               amount:
 *                                 type: number
 *                               allocation:
 *                                 type: number
 *                         monthlyDisbursement:
 *                           type: array
 *                           items:
 *                             type: object
 *                             properties:
 *                               month:
 *                                 type: string
 *                               amount:
 *                                 type: number
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 */

/**
 * @swagger
 * /reliefs/roles:
 *   get:
 *     summary: Get relief roles
 *     description: See roles specifically categorized for interventions.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Role'
 */

/**
 * @swagger
 * /reliefs/{reliefId}/members:
 *   post:
 *     summary: Add a member to a relief
 *     description: Add a user to an intervention with a specific role.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Relief id
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - userId
 *               - roleId
 *             properties:
 *               userId:
 *                 type: integer
 *               roleId:
 *                 type: integer
 *     responses:
 *       "201":
 *         description: Created
 *       "403":
 *         $ref: '#/components/responses/Forbidden'
 *
 *   get:
 *     summary: Get relief members
 *     description: See people who have permissions to that specific intervention.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Relief id
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/ReliefMember'
 *
 * /reliefs/{reliefId}/members/{userId}:
 *   patch:
 *     summary: Update member role
 *     description: Update a user's role within an intervention.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *       - in: path
 *         name: userId
 *         required: true
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - roleId
 *             properties:
 *               roleId:
 *                 type: integer
 *     responses:
 *       "200":
 *         description: OK
 *
 *   delete:
 *     summary: Remove member
 *     description: Remove a user from an intervention.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *       - in: path
 *         name: userId
 *         required: true
 *     responses:
 *       "204":
 *         description: No Content
 */

/**
 * @swagger
 * tags:
 *   name: Relief
 *   description: Relief management
 */

/**
 * @swagger
 * /reliefs:
 *   get:
 *     summary: Get all reliefs
 *     description: Authenticated users can get list of all reliefs.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: title
 *         schema:
 *           type: string
 *         description: Relief title
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [draft, pending-approval, pending, under-review, approved]
 *         description: Relief status
 *       - in: query
 *         name: organizationId
 *         schema:
 *           type: integer
 *         description: Organization ID
 *       - in: query
 *         name: paymentMethod
 *         schema:
 *           type: string
 *           enum: [cash, kind]
 *         description: Relief payment method
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [createdAt, updatedAt, title, status]
 *         description: default to createdAt
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *         description: Sort order. Default is desc
 *       - in: query
 *         name: page
 *         schema:
 *           type: string
 *         description: page number
 *       - in: query
 *         name: paginate
 *         schema:
 *           type: integer
 *           minimum: 1
 *         default: 25
 *         description: Maximum number of reliefs.
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Reliefs fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     reliefs:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/Relief'
 *                     pagination:
 *                       $ref: '#/components/schemas/Pagination'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *   post:
 *     summary: Create a relief
 *     description: Authenticated users can create a relief.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Relief'
 *     responses:
 *       "201":
 *         description: Created
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Relief created successfully
 *                 data:
 *                   $ref: '#/components/schemas/Relief'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 */

/**
 * @swagger
 * /reliefs/my-reliefs:
 *   get:
 *     summary: Get my reliefs
 *     description: Get all reliefs created by the authenticated user.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: title
 *         schema:
 *           type: string
 *         description: Relief title
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [draft, pending-approval, pending, under-review, approved]
 *         description: Relief status
 *       - in: query
 *         name: paymentMethod
 *         schema:
 *           type: string
 *           enum: [cash, kind]
 *         description: Relief payment method
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [createdAt, updatedAt, title, status]
 *         description: default to createdAt
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *         description: Sort order. Default is desc
 *       - in: query
 *         name: page
 *         schema:
 *           type: string
 *         description: page number
 *       - in: query
 *         name: paginate
 *         schema:
 *           type: integer
 *           minimum: 1
 *         default: 25
 *         description: Maximum number of reliefs.
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: My reliefs fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     reliefs:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/Relief'
 *                     pagination:
 *                       $ref: '#/components/schemas/Pagination'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 */

/**
 * @swagger
 * tags:
 *   name: Relief
 *   description: Relief management
 */

/**
 * @swagger
 * /reliefs:
 *   get:
 *     summary: Get all reliefs
 *     description: All users can get list of reliefs.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: title
 *         schema:
 *           type: string
 *         description: Relief title
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [draft, pending-approval, pending, under-review, approved]
 *         description: Relief status
 *       - in: query
 *         name: organizationId
 *         schema:
 *           type: integer
 *         description: Organization ID
 *       - in: query
 *         name: paymentMethod
 *         schema:
 *           type: string
 *           enum: [cash, kind]
 *         description: Relief payment method
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [createdAt, updatedAt, title, status]
 *         description: default to createdAt
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *         description: Sort order. Default is desc
 *       - in: query
 *         name: page
 *         schema:
 *           type: string
 *         description: page number
 *       - in: query
 *         name: paginate
 *         schema:
 *           type: integer
 *           minimum: 1
 *         default: 25
 *         description: Maximum number of reliefs.
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Reliefs fetched successfully
 *                 data:
 *                   $ref: '#/components/schemas/ReliefList'
 *   post:
 *     summary: Create a relief
 *     description: Only admins can create a relief.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Relief'
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Relief created successfully
 *                 data:
 *                   $ref: '#/components/schemas/Relief'
 */

/**
 * @swagger
 * /reliefs/constants:
 *   get:
 *     summary: Get all relief constants
 *     description: Get all relief constants.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: name
 *         schema:
 *           type: string
 *         description: Relief constant name
 *       - in: query
 *         name: class
 *         schema:
 *           type: string
 *         description: Relief constant class e.g currency, payment_method, payment_cycle, payment_type, status, state_indicator, disbursement_condition_operator, disbursement_condition_field, number_of_payment_cycles
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [createdAt, updatedAt, name, class]
 *         description: Sort field. Default is createdAt
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *         description: Sort order. Default is desc
 *       - in: query
 *         name: page
 *         schema:
 *           type: string
 *         description: page number
 *       - in: query
 *         name: paginate
 *         schema:
 *           type: integer
 *           minimum: 1
 *         default: 25
 *         description: Maximum number of relief constants.
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Relief constants fetched successfully
 *                 data:
 *                   $ref: '#/components/schemas/ReliefConstantList'
 *       "401":
 *         description: Unauthorized
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       "403":
 *         description: Forbidden
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       "404":
 *         description: Not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             example:
 *               code: 404
 *               message: Relief constants not found
 */

/**
 * @swagger
 * /reliefs/{reliefId}/submit:
 *   post:
 *     summary: Submit relief for review
 *     description: Submit a relief for review by changing its status to "pending-approval".
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Relief id
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Relief submitted for review successfully
 *                 data:
 *                   $ref: '#/components/schemas/Relief'
 *       "404":
 *         description: Relief not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             example:
 *               code: 404
 *               message: Relief not found
 */

/**
 * @swagger
 * /reliefs/{reliefId}/approve:
 *   post:
 *     summary: Approve or reject a relief intervention
 *     description: Reviewers can approve or reject a relief that is in "pending-approval" status. Requires the "relief_manager" role.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Relief id
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - verdict
 *             properties:
 *               verdict:
 *                 type: string
 *                 enum: [approved, rejected]
 *                 description: Approval decision
 *               reason:
 *                 type: string
 *                 description: Reason for approval or rejection (required for rejection)
 *           example:
 *             verdict: approved
 *             reason: All criteria met and budget verified.
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Relief intervention approved successfully
 *                 data:
 *                   $ref: '#/components/schemas/Relief'
 *       "400":
 *         description: Relief is not pending approval
 *       "403":
 *         description: User does not have permission to approve interventions
 *       "404":
 *         description: Relief not found
 */

/**
 * @swagger
 * /reliefs/{reliefId}/payments/request:
 *   post:
 *     summary: Request payment approval for a relief
 *     description: |
 *       Request payment approval for a relief.
 *       **payment_cycle** is stored on the approval and is used to resolve beneficiaries: only rows whose intervention `paidCycle` matches that round (same rules as **GET** `/reliefs/{reliefId}/beneficiaries?payment_cycle=...`).
 *       **fetchType=full**: server selects all `RealBeneficiary` rows for the request state (from **stateId**, or **beneficiaryFilter.stateOfResidence**) linked to this relief, filtered by **payment_cycle**, optional **tag** (payment cohort), and other **beneficiaryFilter** fields.
 *       **fetchType=partial**: requires **selectedBeneficiaries** (IDs from the same GET listing); only IDs that still match **payment_cycle**, **tag**, state, and filters are attached (extras are dropped).
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Relief ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - reason
 *             properties:
 *               reason:
 *                 type: string
 *                 description: Reason for requesting payment approval
 *                 example: "I have reviewed the relief and it is ready for payment"
 *               payment_authorization_type:
 *                 type: string
 *                 description: Relief payment authorization type
 *                 example: "manual"
 *               documentation:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     title:
 *                       type: string
 *                       example: "Payment authorization"
 *                     description:
 *                       type: string
 *                       example: "Payment authorization document"
 *                     url:
 *                       type: string
 *                       example: "https://example.com/payment-authorization.pdf"
 *                 example:
 *                   - title: "Payment authorization"
 *                     description: "Payment authorization document"
 *                     url: "https://example.com/payment-authorization.pdf"
 *               selectedBeneficiaries:
 *                 type: array
 *                 items:
 *                   type: integer
 *                 example:
 *                   - 1
 *                   - 2
 *                   - 3
 *               date_of_request:
 *                 type: string
 *                 format: date
 *                 example: "2024-01-01"
 *               payment_cycle:
 *                 type: integer
 *                 description: Payment round (1-based). Must match GET `/reliefs/{reliefId}/beneficiaries?payment_cycle=` — used to filter intervention `paidCycle` when resolving beneficiaries.
 *                 example: 1
 *               tag:
 *                 type: string
 *                 description: Payment cohort (e.g. worldbank-001). Send **once** here only — exact match on **real_beneficiaries.tag**. Same value as GET `/beneficiaries?tag=`.
 *                 example: worldbank-001
 *               isDueForPayment:
 *                 type: boolean
 *                 description: Legacy. Optional exact match on **isDueForPayment**. Prefer **tag** for approved cohorts from tag upload.
 *                 example: true
 *               stateId:
 *                 type: number
 *                 description: The state the payment is being requested for
 *                 example: 5
 *               fetchType:
 *                 type: string
 *                 enum: [partial, full]
 *                 description: partial = submit **selectedBeneficiaries** (validated against payment_cycle and filters). full = server loads all matching beneficiaries for the state.
 *                 example: partial
 *               beneficiaryFilter:
 *                 type: object
 *                 description: Optional filters on **real_beneficiaries** (used for full mode, and intersected with selected IDs for partial). State defaults from **stateId** if **stateOfResidence** is omitted.
 *                 properties:
 *                   stateOfResidence:
 *                     type: string
 *                     example: Lagos
 *                   cityOfResidence:
 *                     type: string
 *                   ward:
 *                     type: string
 *                   community:
 *                     type: string
 *                   isDueForPayment:
 *                     type: boolean
 *                   hasBeenVerified:
 *                     type: boolean
 *                   fullName:
 *                     type: string
 *                   telephoneNo:
 *                     type: string
 *                   bankName:
 *                     type: string
 *                   accountNo:
 *                     type: string
 *                   legacyId:
 *                     type: string
 *                   nin:
 *                     type: string
 *                   bvn:
 *                     type: string
 *                   stateOfOrigin:
 *                     type: string
 *                   sex:
 *                     type: string
 *                     enum: [male, female]
 *     responses:
 *       "200":
 *         description: OK - Payment approval requested successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Payment approval requested successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     reliefId:
 *                       type: integer
 *                       example: 1
 *                     reason:
 *                       type: string
 *                       example: "I have reviewed the relief and it is ready for payment"
 *       "400":
 *         $ref: '#/components/responses/BadRequest'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 */
/**
 * @swagger
 * /reliefs/{reliefId}/payments/approve:
 *   post:
 *     summary: Approve or reject payment approval for a relief
 *     description: Approve or reject a payment approval request for a relief. If rejected, a reason is required.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Relief ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - paymentApprovalId
 *               - verdict
 *             properties:
 *               paymentApprovalId:
 *                 type: integer
 *                 description: ID of the payment approval to approve or reject
 *                 example: 1
 *               verdict:
 *                 type: string
 *                 enum: [approved, rejected]
 *                 description: Approval decision
 *                 example: approved
 *               approvedBeneficiaries:
 *                 type: array
 *                 items:
 *                   type: integer
 *                 description: Array of beneficiary IDs to approve (required when verdict is approved)
 *                 example: [1, 2, 3]
 *               reason:
 *                 type: string
 *                 description: Reason for approval or rejection (required when verdict is rejected)
 *                 example: "I have reviewed the relief and it is ready for payment"
 *           examples:
 *             approve:
 *               summary: Approve payment
 *               value:
 *                 paymentApprovalId: 1
 *                 verdict: approved
 *                 reason: "I have reviewed the relief and it is ready for payment"
 *             reject:
 *               summary: Reject payment
 *               value:
 *                 paymentApprovalId: 1
 *                 verdict: rejected
 *                 reason: "Insufficient documentation provided"
 *     responses:
 *       "200":
 *         description: OK - Payment approval approved or rejected successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Payment approval approved or rejected successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     reliefId:
 *                       type: integer
 *                       example: 1
 *                     verdict:
 *                       type: string
 *                       example: "approved"
 *                     reason:
 *                       type: string
 *                       example: "I have reviewed the relief and it is ready for payment"
 *       "400":
 *         $ref: '#/components/responses/BadRequest'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 */

/**
 * where to return the doc back
 */

/**
 * @swagger
 * /reliefs/payments/remita-bulk-single-detail/{bulkReference}/{paymentIdentifier}:
 *   get:
 *     summary: Get Remita single payment detail
 *     description: Get detail for one transaction within a bulk batch. Connect Gateway API - integration/bulk/payment/single/detail.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: bulkReference
 *         required: true
 *         schema:
 *           type: string
 *         description: Batch reference (batchRef from bulk initiate)
 *       - in: path
 *         name: paymentIdentifier
 *         required: true
 *         schema:
 *           type: string
 *         description: Transaction ref / payment identifier for the single item
 *     responses:
 *       "200":
 *         description: OK - Remita single payment detail
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *                 data:
 *                   type: object
 *                   description: Remita response for that single transaction
 *       "400":
 *         $ref: '#/components/responses/BadRequest'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 */

/**
 * @swagger
 * /reliefs/payments/test-remita-bulk:
 *   post:
 *     summary: Test Remita bulk fund transfer
 *     description: Sends a sample payload to Remita Connect Gateway bulk fund transfer endpoint. No relief data used - for integration testing only.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       "200":
 *         description: OK - Remita bulk transfer test initiated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 status:
 *                   type: string
 *                   example: test_initiated
 *                 message:
 *                   type: string
 *                   example: Remita bulk fund transfer test initiated successfully.
 *                 data:
 *                   type: object
 *                   properties:
 *                     remitaResponse:
 *                       type: object
 *                       description: Raw response from Remita API
 *       "400":
 *         $ref: '#/components/responses/BadRequest'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 */

/**
 * @swagger
 * /reliefs/{reliefId}/payments/initiate:
 *   post:
 *     summary: Initiate payment for a relief scheduler
 *     description: Creates payment records for beneficiaries in the specified payment scheduler and queues them for processing. The relief must be in 'can-be-paid' status.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Relief ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - schedulerId
 *             properties:
 *               schedulerId:
 *                 type: integer
 *                 example: 1
 *                 description: Payment scheduler ID - determines which beneficiaries will be paid
 *     responses:
 *       "202":
 *         description: Accepted - Payment processing initiated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Payment processing initiated successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     reliefId:
 *                       type: integer
 *                       example: 1
 *                     schedulerId:
 *                       type: integer
 *                       example: 1
 *                     schedulerTitle:
 *                       type: string
 *                       example: "Q1 2024 Payment Schedule"
 *                     totalBeneficiaries:
 *                       type: integer
 *                       example: 100
 *                     existingPayments:
 *                       type: integer
 *                       example: 0
 *                     newPaymentsQueued:
 *                       type: integer
 *                       example: 100
 *                     queuedPayments:
 *                       type: integer
 *                       example: 100
 *       "400":
 *         $ref: '#/components/responses/BadRequest'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 */

/**
 * @swagger
 * /reliefs/{reliefId}/payments/initiate-csv-pending:
 *   post:
 *     summary: "[TEMP] Initiate payments from CSV pending list (by state)"
 *     description: |
 *       Temporary fast path for beneficiaries extracted to `pending_deffient_states.csv` who were not paid.
 *       Filters CSV rows by `schedulerId`, `state` (e.g. KANO, ZAMFARA), and the scheduler's `payment_cycle`.
 *       Builds the same Remita bulk payload as POST `/reliefs/{reliefId}/payments/initiate`, using bank/account fields from the CSV.
 *       Skips rows already present in `new_payments` for that scheduler and cycle. Does not require `hasPaymentInitialised` to be false.
 *       Default CSV path is `pending_deffient_states.csv` in the app working directory unless `csvPath` is provided.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Relief ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - schedulerId
 *               - state
 *             properties:
 *               schedulerId:
 *                 type: integer
 *                 example: 29
 *                 description: Payment scheduler ID (must match CSV column schedulerId)
 *               state:
 *                 type: string
 *                 example: KANO
 *                 description: State of residence filter (case-insensitive), e.g. KANO or ZAMFARA
 *               csvPath:
 *                 type: string
 *                 example: pending_deffient_states.csv
 *                 description: Optional path to CSV file (absolute or relative to app cwd)
 *               chunkSize:
 *                 type: integer
 *                 example: 1000
 *                 minimum: 100
 *                 maximum: 5000
 *                 description: Rows per Remita chunk (default 1000)
 *     responses:
 *       "202":
 *         description: Accepted - CSV pending payment initiation queued
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: CSV pending payment initiation queued for KANO (50488 rows, chunks of 1000).
 *                 data:
 *                   type: object
 *                   properties:
 *                     source:
 *                       type: string
 *                       example: csv-pending
 *                     reliefId:
 *                       type: integer
 *                       example: 37
 *                     schedulerId:
 *                       type: integer
 *                       example: 29
 *                     state:
 *                       type: string
 *                       example: KANO
 *                     paymentCycle:
 *                       type: integer
 *                       example: 2
 *                     csvPath:
 *                       type: string
 *                     totalInCsv:
 *                       type: integer
 *                       example: 50488
 *                     chunkSize:
 *                       type: integer
 *                       example: 1000
 *                     queued:
 *                       type: boolean
 *                       example: true
 *                     job:
 *                       type: object
 *                       properties:
 *                         id:
 *                           type: string
 *                         jobId:
 *                           type: string
 *                           example: initiate-csv-pending:29:KANO:cycle:2
 *                         state:
 *                           type: string
 *                           example: waiting
 *       "400":
 *         $ref: '#/components/responses/BadRequest'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 */

/**
 * @swagger
 * /reliefs/{reliefId}/payments/initiate-db-pending:
 *   post:
 *     summary: Initiate payments from DB (approval minus new_payments, by state)
 *     description: |
 *       Resumes partial state payments. Queues Bull job `initiate-db-pending-payments`
 *       (worker: `src/jobs/dbPendingPayment.job.js`) — separate from normal
 *       `initiate-relief-payments` in `paymentProcessing.job.js`. SQL helpers live in
 *       `src/services/dbPendingPayment.service.js`. Loads from `real_relief_request_payments`
 *       + `real_beneficiaries`, excludes rows already in `new_payments`, then Remita in
 *       chunks (default 1000). Insert/commit → Remita → update/commit to reduce lock waits.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - schedulerId
 *               - paymentCycle
 *             properties:
 *               schedulerId:
 *                 type: integer
 *                 example: 29
 *               paymentCycle:
 *                 type: integer
 *                 example: 2
 *                 description: Must match the scheduler payment_cycle
 *               state:
 *                 type: string
 *                 example: KANO
 *                 description: State name (use state or stateId)
 *               stateId:
 *                 type: integer
 *                 example: 33
 *               chunkSize:
 *                 type: integer
 *                 example: 1000
 *     responses:
 *       "202":
 *         description: Accepted — returns counts before queue runs
 *       "400":
 *         $ref: '#/components/responses/BadRequest'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 */

/**
 * @swagger
 * /reliefs/{reliefId}/payments/initiation-jobs:
 *   get:
 *     summary: List payment initiation Bull jobs for a relief
 *     description: |
 *       Returns jobs from the `payment-initiation` queue whose name is `initiate-relief-payments`
 *       and whose payload matches this relief (same queue as POST `/reliefs/{reliefId}/payments/initiate`).
 *       Results are merged from the requested Bull states, sorted by job timestamp (newest first), then truncated to `limit`.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Relief ID
 *       - in: query
 *         name: limit
 *         required: false
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 200
 *           default: 50
 *         description: Max number of matching jobs to return after merge and sort
 *       - in: query
 *         name: schedulerId
 *         required: false
 *         schema:
 *           type: integer
 *         description: If set, only jobs whose job data includes this scheduler id
 *       - in: query
 *         name: states
 *         required: false
 *         schema:
 *           type: string
 *           example: "waiting,active,delayed,completed,failed"
 *         description: |
 *           Comma-separated Bull job states to scan (subset of waiting, active, delayed, completed, failed, paused).
 *           Defaults to waiting,active,delayed,completed,failed.
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Payment initiation jobs retrieved
 *                 data:
 *                   type: object
 *                   properties:
 *                     reliefId:
 *                       type: integer
 *                     queueName:
 *                       type: string
 *                       example: payment-initiation
 *                     jobName:
 *                       type: string
 *                       example: initiate-relief-payments
 *                     queueJobCounts:
 *                       type: object
 *                       nullable: true
 *                       description: Bull queue counts (if available)
 *                     jobs:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           bullJobId:
 *                             type: string
 *                           definedJobId:
 *                             type: string
 *                             nullable: true
 *                           name:
 *                             type: string
 *                           state:
 *                             type: string
 *                           data:
 *                             type: object
 *                           progress:
 *                             nullable: true
 *                           attemptsMade:
 *                             type: integer
 *                           optsAttempts:
 *                             type: integer
 *                             nullable: true
 *                           timestamp:
 *                             type: integer
 *                             nullable: true
 *                           processedOn:
 *                             type: integer
 *                             nullable: true
 *                           finishedOn:
 *                             type: integer
 *                             nullable: true
 *                           failedReason:
 *                             type: string
 *                             nullable: true
 *                           returnvalue:
 *                             nullable: true
 *       "400":
 *         $ref: '#/components/responses/BadRequest'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 */

/**
 * @swagger
 * /reliefs/{reliefId}/payments/initiation-jobs/clear:
 *   post:
 *     summary: Bulk-remove payment initiation Bull jobs for a relief (Redis)
 *     description: |
 *       Removes jobs named `initiate-relief-payments` whose payload matches this relief, from the states you pass
 *       (default completed,failed,waiting,delayed,paused — not active). Capped per request (`maxRemovals`, default 500).
 *       Use after DB resets so stale completed jobs do not block re-initiation. Active jobs are skipped.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               states:
 *                 type: string
 *                 example: "completed,failed,waiting,delayed"
 *               schedulerId:
 *                 type: integer
 *               maxRemovals:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 2000
 *                 default: 500
 *     responses:
 *       "200":
 *         description: OK
 *       "400":
 *         $ref: '#/components/responses/BadRequest'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 */

/**
 * @swagger
 * /reliefs/{reliefId}/payments/initiation-jobs/{bullJobId}:
 *   delete:
 *     summary: Remove one payment initiation Bull job by id (Redis)
 *     description: |
 *       Deletes a single job if it belongs to this relief and is `initiate-relief-payments`.
 *       Cannot remove an active job (returns 409).
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *       - in: path
 *         name: bullJobId
 *         required: true
 *         schema:
 *           type: string
 *         description: Bull numeric job id (from list initiation-jobs)
 *     responses:
 *       "200":
 *         description: OK
 *       "400":
 *         $ref: '#/components/responses/BadRequest'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "403":
 *         $ref: '#/components/responses/Forbidden'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 *       "409":
 *         description: Job is active
 */

/**
 * @swagger
 * /reliefs/{reliefId}/payments/batches/remita-sync:
 *   post:
 *     summary: Sync NewPayment rows for one Remita batch from Remita (on demand)
 *     description: |
 *       Fetches bulk transaction detail from Remita for the given `batchRef` and updates matching `new_payment` rows for this relief.
 *       Listing payments (`GET .../payments`) no longer triggers this — call this when viewing or reconciling a specific batch.
 *       Set `reconcileFailed` to true to re-check rows already marked failed (e.g. after Remita resolves an issue).
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - batchRef
 *             properties:
 *               batchRef:
 *                 type: string
 *                 example: "1777273539893ww62oely"
 *               reconcileFailed:
 *                 type: boolean
 *                 default: false
 *     responses:
 *       "200":
 *         description: OK
 *       "400":
 *         $ref: '#/components/responses/BadRequest'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 */

/**
 * @swagger
 * /reliefs/{reliefId}/payments/{schedulerId}/status:
 *   get:
 *     summary: Get payment status for a relief scheduler
 *     description: Get payment statistics and all transactions for a specific payment scheduler. Returns counts by status (pending, processing, success, failed), queue info, and the full list of payment transactions.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Relief ID
 *       - in: path
 *         name: schedulerId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Payment scheduler ID ( ReliefPaymentScheduler id)
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Payment status retrieved successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     reliefId:
 *                       type: integer
 *                       example: 1
 *                     totalPayments:
 *                       type: integer
 *                       example: 1000
 *                     totalAmount:
 *                       type: string
 *                       example: "5000000.00"
 *                     statusBreakdown:
 *                       type: object
 *                       properties:
 *                         pending:
 *                           type: object
 *                           properties:
 *                             count:
 *                               type: integer
 *                               example: 200
 *                             total:
 *                               type: string
 *                               example: "1000000.00"
 *                         processing:
 *                           type: object
 *                           properties:
 *                             count:
 *                               type: integer
 *                               example: 50
 *                             total:
 *                               type: string
 *                               example: "250000.00"
 *                         success:
 *                           type: object
 *                           properties:
 *                             count:
 *                               type: integer
 *                               example: 700
 *                             total:
 *                               type: string
 *                               example: "3500000.00"
 *                         failed:
 *                           type: object
 *                           properties:
 *                             count:
 *                               type: integer
 *                               example: 50
 *                             total:
 *                               type: string
 *                               example: "250000.00"
 *                     queueInfo:
 *                       type: object
 *                       description: Queue status information for pending payments
 *                       nullable: true
 *                       properties:
 *                         waiting:
 *                           type: object
 *                           properties:
 *                             count:
 *                               type: integer
 *                               example: 20
 *                             total:
 *                               type: string
 *                               example: "200000.00"
 *                             message:
 *                               type: string
 *                               example: "20 payments are waiting in queue to be processed"
 *                         active:
 *                           type: object
 *                           properties:
 *                             count:
 *                               type: integer
 *                               example: 0
 *                             total:
 *                               type: string
 *                               example: "0.00"
 *                             message:
 *                               type: string
 *                               example: "No payments currently being processed"
 *                         notInQueue:
 *                           type: object
 *                           properties:
 *                             count:
 *                               type: integer
 *                               example: 0
 *                             total:
 *                               type: string
 *                               example: "0.00"
 *                             message:
 *                               type: string
 *                               example: "All pending payments are in queue"
 *                             paymentIds:
 *                               type: array
 *                               items:
 *                                 type: integer
 *                               description: Payment IDs that are pending but not in queue (may need re-queuing)
 *                         summary:
 *                           type: object
 *                           properties:
 *                             totalPending:
 *                               type: integer
 *                               example: 20
 *                             inQueue:
 *                               type: integer
 *                               example: 20
 *                             notInQueue:
 *                               type: integer
 *                               example: 0
 *                             status:
 *                               type: string
 *                               enum: [ok, warning]
 *                               example: "ok"
 *                               description: "ok if all pending payments are in queue, warning if some are not"
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 */

/**
 * @swagger
 * /reliefs/{reliefId}/payments/fix-inconsistencies:
 *   post:
 *     summary: Fix payment data inconsistencies
 *     description: Syncs payment status with job results for payments that have completed/failed jobs in the queue but are still marked as pending in the database. This fixes data inconsistencies where jobs finished processing but payment status wasn't updated.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Relief ID
 *     responses:
 *       "200":
 *         description: OK - Payment inconsistencies fixed
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Payment data inconsistencies fixed
 *                 data:
 *                   type: object
 *                   properties:
 *                     reliefId:
 *                       type: integer
 *                       example: 20
 *                     fixed:
 *                       type: integer
 *                       example: 20
 *                       description: Number of payments fixed
 *                     skipped:
 *                       type: integer
 *                       example: 0
 *                       description: Number of payments skipped (no job found)
 *                     errors:
 *                       type: integer
 *                       example: 0
 *                       description: Number of errors encountered
 *                     details:
 *                       type: object
 *                       properties:
 *                         fixed:
 *                           type: array
 *                           items:
 *                             type: object
 *                             properties:
 *                               paymentId:
 *                                 type: integer
 *                                 example: 131
 *                               oldStatus:
 *                                 type: string
 *                                 example: "pending"
 *                               newStatus:
 *                                 type: string
 *                                 example: "success"
 *                               reason:
 *                                 type: string
 *                                 example: "Job completed successfully - payment status synced with job result"
 *                         skipped:
 *                           type: array
 *                           items:
 *                             type: object
 *                             properties:
 *                               paymentId:
 *                                 type: integer
 *                               reason:
 *                                 type: string
 *                                 example: "No completed or failed job found in queue"
 *                         errors:
 *                           type: array
 *                           items:
 *                             type: object
 *                             properties:
 *                               paymentId:
 *                                 type: integer
 *                               error:
 *                                 type: string
 *                     message:
 *                       type: string
 *                       example: "Fixed 20 payment(s), skipped 0, 0 error(s)"
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 */

/**
 * @swagger
 * /reliefs/{reliefId}/payments:
 *   get:
 *     summary: Get payments for a relief
 *     description: |
 *       Paginated list of **individual** NewPayment rows (one per beneficiary line). Use query filters such as `batchRef`
 *       to narrow results. Remita status sync is not performed here; use `POST .../payments/batches/remita-sync` for a batch.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Relief ID
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [pending, processing, success, failed]
 *         description: Filter by payment status
 *       - in: query
 *         name: schedulerId
 *         schema:
 *           type: integer
 *         description: Optional. Filter payments by scheduler (reliefPaymentSchedulerId)
 *       - in: query
 *         name: beneficiaryId
 *         schema:
 *           type: integer
 *         description: Optional. Filter payments by beneficiaryId
 *       - in: query
 *         name: payment_cycle
 *         schema:
 *           type: integer
 *         description: Optional. Filter payments by payment cycle
 *       - in: query
 *         name: paymentIdentifier
 *         schema:
 *           type: string
 *         description: Optional. Filter payments by payment identifier
 *       - in: query
 *         name: batchRef
 *         schema:
 *           type: string
 *         description: Optional. Filter payments by batch reference
 *       - in: query
 *         name: stateId
 *         schema:
 *           type: integer
 *         description: Optional. Filter payments by stateId
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *         description: Page number
 *       - in: query
 *         name: paginate
 *         schema:
 *           type: integer
 *           minimum: 1
 *         default: 25
 *         description: Number of items per page
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [createdAt, amount, status]
 *         default: createdAt
 *         description: Sort field
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *         default: desc
 *         description: Sort order
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Payment status retrieved successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     reliefId:
 *                       type: integer
 *                     schedulerId:
 *                       type: integer
 *                       nullable: true
 *                     totalPayments:
 *                       type: integer
 *                     totalAmount:
 *                       type: string
 *                     processedPercentage:
 *                       type: number
 *                     statusBreakdown:
 *                       type: object
 *                     queueInfo:
 *                       type: object
 *                     transactions:
 *                       type: array
 *                       items:
 *                         type: object
 *                     payments:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           id:
 *                             type: integer
 *                           reliefId:
 *                             type: integer
 *                           beneficiaryId:
 *                             type: integer
 *                           amount:
 *                             type: string
 *                           currency:
 *                             type: string
 *                           status:
 *                             type: string
 *                             enum: [pending, processing, success, failed]
 *                           reference:
 *                             type: string
 *                             nullable: true
 *                           failureReason:
 *                             type: string
 *                             nullable: true
 *                           processedAt:
 *                             type: string
 *                             format: date-time
 *                             nullable: true
 *                           beneficiary:
 *                             type: object
 *                             properties:
 *                               id:
 *                                 type: integer
 *                               firstName:
 *                                 type: string
 *                               surname:
 *                                 type: string
 *                               fullName:
 *                                 type: string
 *                               accountNo:
 *                                 type: string
 *                               bankName:
 *                                 type: string
 *                     pagination:
 *                       type: object
 *                       properties:
 *                         limit:
 *                           type: integer
 *                         page:
 *                           type: integer
 *                         totalResults:
 *                           type: integer
 *                         totalPages:
 *                           type: integer
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 */

/**
 * @swagger
 * /reliefs/{reliefId}/payments/retry:
 *   post:
 *     summary: Retry failed payments for a relief
 *     description: Queues all failed payments (with less than 3 retry attempts) for retry processing.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Relief ID
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Failed payments queued for retry
 *                 data:
 *                   type: object
 *                   properties:
 *                     reliefId:
 *                       type: integer
 *                       example: 1
 *                     retriedPayments:
 *                       type: integer
 *                       example: 50
 *                     message:
 *                       type: string
 *                       example: "50 failed payments queued for retry"
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 */


/**
 * @swagger
 * /reliefs/{reliefId}:
 *   get:
 *     summary: Get a relief
 *     description: Get a relief by ID. Supports filtering and pagination for beneficiaries.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Relief id
 *       - in: query
 *         name: firstName
 *         schema:
 *           type: string
 *         description: Filter beneficiaries by first name (partial match)
 *       - in: query
 *         name: surname
 *         schema:
 *           type: string
 *         description: Filter beneficiaries by surname (partial match)
 *       - in: query
 *         name: stateOfOrigin
 *         schema:
 *           type: string
 *         description: Filter beneficiaries by state of origin
 *       - in: query
 *         name: stateOfResidence
 *         schema:
 *           type: string
 *         description: Filter beneficiaries by state of residence
 *       - in: query
 *         name: cityOfResidence
 *         schema:
 *           type: string
 *         description: Filter beneficiaries by city of residence
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         description: Page number for beneficiaries (default 1)
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 20
 *         description: Items per page for beneficiaries (default 20, max 100)
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Relief fetched successfully
 *                 data:
 *                   allOf:
 *                     - $ref: '#/components/schemas/Relief'
 *                     - type: object
 *                       properties:
 *                         beneficiariesPagination:
 *                           type: object
 *                           description: Pagination metadata for beneficiaries list
 *                           properties:
 *                             limit:
 *                               type: integer
 *                               example: 20
 *                             page:
 *                               type: integer
 *                               example: 1
 *                             totalResults:
 *                               type: integer
 *                               example: 150
 *                             totalPages:
 *                               type: integer
 *                               example: 8
 *   patch:
 *     summary: Update a relief
 *     description: Only admins can update a relief. All fields are optional.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Relief id
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ReliefUpdateBody'
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Relief updated successfully
 *                 data:
 *                   $ref: '#/components/schemas/Relief'
 *   delete:
 *     summary: Delete a relief
 *     description: Only admins can delete a relief.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Relief id
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Relief deleted successfully
 */

/**
 * @swagger
 * /reliefs/track:
 *   get:
 *     summary: Track relief interventions
 *     description: Get tracking data for relief interventions assigned to the current user.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: title
 *         schema:
 *           type: string
 *         description: Relief title filter
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [draft, pending-approval, pending, under-review, approved]
 *         description: Relief status filter
 *       - in: query
 *         name: paymentMethod
 *         schema:
 *           type: string
 *           enum: [cash, kind]
 *         description: Payment method filter
 *       - in: query
 *         name: isComplete
 *         schema:
 *           type: boolean
 *         description: Filter by completion status
 *       - in: query
 *         name: needsAttention
 *         schema:
 *           type: boolean
 *         description: Filter by attention needed status
 *       - in: query
 *         name: urgency
 *         schema:
 *           type: string
 *           enum: [low, medium, high, critical]
 *         description: Filter by urgency level
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [createdAt, updatedAt, title, status, urgency]
 *         description: Sort field. Default is createdAt
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *         default: desc
 *         description: Sort order
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         description: Page number
 *       - in: query
 *         name: paginate
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 25
 *         description: Number of items per page
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Your relief tracking data fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     trackingData:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/ReliefTracking'
 *                     pagination:
 *                       $ref: '#/components/schemas/Pagination'
 *       "401":
 *         description: Unauthorized
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */

/**
 * @swagger
 * /reliefs/my-incomplete:
 *   get:
 *     summary: Get user's incomplete interventions
 *     description: Get incomplete relief interventions assigned to the current user.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: title
 *         schema:
 *           type: string
 *         description: Relief title filter
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [draft, pending-approval, pending, under-review, approved]
 *         description: Relief status filter
 *       - in: query
 *         name: urgency
 *         schema:
 *           type: string
 *           enum: [low, medium, high, critical]
 *         description: Filter by urgency level
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [createdAt, updatedAt, title, status, urgency]
 *         description: Sort field. Default is createdAt
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *         default: desc
 *         description: Sort order
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         description: Page number
 *       - in: query
 *         name: paginate
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 25
 *         description: Number of items per page
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Your incomplete interventions fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     interventions:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/ReliefTracking'
 *                     pagination:
 *                       $ref: '#/components/schemas/Pagination'
 *       "401":
 *         description: Unauthorized
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */

/**
 * @swagger
 * /reliefs/{reliefId}/donate:
 *   post:
 *     summary: Donate to a relief
 *     description: Donate to a relief by an existing sponsor or new sponsor title.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Relief id
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - amount
 *             properties:
 *               sponsorId:
 *                 type: integer
 *                 description: Existing sponsor ID (optional)
 *               sponsorTitle:
 *                 type: string
 *                 description: Sponsor title (required if sponsorId is not provided)
 *               amount:
 *                 type: number
 *                 description: Donation amount
 *               currency:
 *                 type: string
 *                 default: NGN
 *                 description: Currency code
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Donation successful
 *                 data:
 *                   type: object
 *                   properties:
 *                     reliefId:
 *                       type: integer
 *                     sponsorId:
 *                       type: integer
 *                     totalContribution:
 *                       type: number
 *                     currency:
 *                       type: string
 *       "404":
 *         description: Not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *
 * /reliefs/{reliefId}/roles:
 *   post:
 *     summary: Create a custom relief role
 *     description: Create a new role specific to this relief.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *               - permissions
 *             properties:
 *               name:
 *                 type: string
 *               description:
 *                 type: string
 *               permissions:
 *                 type: array
 *                 items:
 *                   type: integer
 *     responses:
 *       "201":
 *         description: Created
 *       "400":
 *         $ref: '#/components/responses/BadRequest'
 *
 *   get:
 *     summary: Get all roles for a relief
 *     description: Retrieve both Global Default and Custom roles for this relief.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 roles:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/ReliefRole'
 *
 * /reliefs/{reliefId}/roles/{roleId}:
 *   get:
 *     summary: Get a specific relief role
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *       - in: path
 *         name: roleId
 *         required: true
 *     responses:
 *       "200":
 *         description: OK
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 *
 *   patch:
 *     summary: Update a custom relief role
 *     description: Modify a custom role. Global roles cannot be modified.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *       - in: path
 *         name: roleId
 *         required: true
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *               description:
 *                 type: string
 *               permissions:
 *                 type: array
 *                 items:
 *                   type: integer
 *     responses:
 *       "200":
 *         description: OK
 *       "403":
 *         description: Forbidden (editing global role)
 *
 *   delete:
 *     summary: Delete a custom relief role
 *     description: Remove a custom role. Cannot delete if members are assigned.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *       - in: path
 *         name: roleId
 *         required: true
 *     responses:
 *       "204":
 *         description: No Content
 *       "400":
 *         description: Bad Request (active members)
 */

/**
 * @swagger
 * /reliefs/{reliefId}/dashboard:
 *   get:
 *     summary: Get intervention dashboard statistics
 *     description: Returns aggregated data for a specific relief intervention, including beneficiary counts, budget usage, and demographics.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Relief ID
 *       - in: query
 *         name: zone
 *         schema:
 *           type: string
 *         description: Filter by region/zone
 *       - in: query
 *         name: month
 *         schema:
 *           type: string
 *         description: Filter by month (e.g., JAN, FEB)
 *       - in: query
 *         name: year
 *         schema:
 *           type: integer
 *         description: Filter by year (e.g., 2025)
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Relief dashboard statistics fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     totalBeneficiaries:
 *                       type: number
 *                     verifiedBeneficiariesCount:
 *                       type: number
 *                     totalAmountPaid:
 *                       type: number
 *                       description: Sum of total_amount_paid on beneficiary_interventions for this relief (nested under data.stats)
 *                     charts:
 *                       type: object
 *                       properties:
 *                         disbursementByRegion:
 *                           type: array
 *                           items:
 *                             type: object
 *                             properties:
 *                               region:
 *                                 type: string
 *                               totalQuota:
 *                                 type: number
 *                               amount:
 *                                 type: number
 *                         monthlyDisbursement:
 *                           type: array
 *                           items:
 *                             type: object
 *                             properties:
 *                               month:
 *                                 type: string
 *                               amount:
 *                                 type: number
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "403":
 *         $ref: '#/components/responses/Forbidden'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 */

/**
 * @swagger
 * /reliefs/{reliefId}/expand:
 *   patch:
 *     summary: Update relief
 *     description: Users with 'permissions.manage' permission can update a relief.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *         description: relief id
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ExpandReliefBody'
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Organisation updated successfully
 *                 data:
 *                   $ref: '#/components/schemas/Organisation'
 */

/**
 * @swagger
 * /reliefs/expansions:
 *   get:
 *     summary: Get all relief expansions
 *     description: Fetch all relief expansions with pagination and filtering
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [draft, pending-approval, pending, under-review, approved, rejected]
 *         description: Filter by expansion status
 *       - in: query
 *         name: reliefId
 *         schema:
 *           type: integer
 *         description: Filter by relief ID
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *         description: Page number
 *       - in: query
 *         name: paginate
 *         schema:
 *           type: integer
 *           default: 10
 *         description: Number of items per page
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           default: createdAt
 *         description: Field to sort by
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [ASC, DESC]
 *           default: DESC
 *         description: Sort order
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Relief expansions fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     expansions:
 *                       type: array
 *                       items:
 *                         type: object
 *                     pagination:
 *                       type: object
 *                       properties:
 *                         limit:
 *                           type: integer
 *                         page:
 *                           type: integer
 *                         totalResults:
 *                           type: integer
 *                         totalPages:
 *                           type: integer
 */

/**
 * @swagger
 * /reliefs/expansions/{expansionId}:
 *   get:
 *     summary: Get relief expansion by ID
 *     description: Fetch a specific relief expansion by its ID
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: expansionId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Relief expansion ID
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Relief expansion fetched successfully
 *                 data:
 *                   type: object
 *       "404":
 *         description: Relief expansion not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */

/**
 * @swagger
 * /reliefs/expansions/{expansionId}/review:
 *   post:
 *     summary: Review relief expansion (approve or reject)
 *     description: Review a relief expansion by accepting or rejecting it. If rejected, reason for rejection is required.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: expansionId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Relief expansion ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - verdict
 *             properties:
 *               verdict:
 *                 type: string
 *                 enum: [accept, reject]
 *                 description: Review verdict - either accept or reject
 *                 example: accept
 *               reasonForRejection:
 *                 type: string
 *                 nullable: true
 *                 description: Reason for rejection (required if verdict is reject, optional if accept)
 *                 example: null
 *           examples:
 *             accept:
 *               summary: Accept expansion
 *               value:
 *                 verdict: accept
 *                 reasonForRejection: null
 *               description: When accepting, reasonForRejection is optional and can be null or omitted
 *             reject:
 *               summary: Reject expansion
 *               value:
 *                 verdict: reject
 *                 reasonForRejection: "Budget constraints and insufficient documentation"
 *               description: When rejecting, reasonForRejection is required
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Relief expansion approved successfully
 *                 data:
 *                   type: object
 *       "400":
 *         description: Bad Request (missing reason for rejection or invalid verdict)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             example:
 *               code: 400
 *               message: Reason for rejection is required when rejecting an expansion
 *       "404":
 *         description: Relief expansion not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */


/**
 * @swagger
 * /reliefs/suspend:
 *   post:
 *     summary: Suspend relief
 *     description: Suspend a relief with a reason.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - reason
 *               - reliefId
 *             properties:
 *               reason:
 *                 type: string
 *                 example: Suspended due to budget constraints
 *               reliefId:
 *                 type: integer
 *                 example: 1
 *           example:
 *             reason: Suspended due to budget constraints
 *             reliefId: 1
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Relief suspended successfully
 *                 data:
 *                   $ref: '#/components/schemas/SuspendRelief'
 *       "400":
 *         $ref: '#/components/responses/BadRequest'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "404":
 *         description: Relief not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             example:
 *               code: 404
 *               message: Relief not found
 */





// Beneficiary Management
/**
 * @swagger
 * /reliefs/{reliefId}/beneficiaries:
 *   get:
 *     summary: Get beneficiaries for a relief (intervention)
 *     description: |
 *       Returns beneficiaries linked to a relief via the BeneficiaryIntervention table, with filtering and pagination.
 *       Optional **payment_cycle** filters to people **eligible for that payment round** (see parameter below): e.g. `payment_cycle=2` with `stateOfResidence` returns rows whose `paidCycle` indicates they already received the first tranche and are due for the second, in that state.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *         description: The ID of the relief intervention
 *         example: 37
 *       - in: query
 *         name: q
 *         schema:
 *           type: string
 *         description: Search across fullName, telephoneNo, accountNo, bankName, legacyId, nin, bvn
 *       - in: query
 *         name: beneficiaryId
 *         schema:
 *           type: integer
 *       - in: query
 *         name: fullName
 *         schema:
 *           type: string
 *       - in: query
 *         name: telephoneNo
 *         schema:
 *           type: string
 *       - in: query
 *         name: bankName
 *         schema:
 *           type: string
 *       - in: query
 *         name: accountNo
 *         schema:
 *           type: string
 *       - in: query
 *         name: legacyId
 *         schema:
 *           type: string
 *       - in: query
 *         name: nin
 *         schema:
 *           type: string
 *       - in: query
 *         name: bvn
 *         schema:
 *           type: string
 *       - in: query
 *         name: sex
 *         schema:
 *           type: string
 *           enum: [male, female]
 *       - in: query
 *         name: hasBeenVerified
 *         schema:
 *           type: boolean
 *       - in: query
 *         name: tag
 *         schema:
 *           type: string
 *         description: Optional. Exact match on **real_beneficiaries.tag** (payment cohort from tag upload).
 *       - in: query
 *         name: isDueForPayment
 *         schema:
 *           type: boolean
 *         description: Legacy. Optional filter on `isDueForPayment`. Prefer **tag**.
 *       - in: query
 *         name: stateOfOrigin
 *         schema:
 *           type: string
 *       - in: query
 *         name: stateOfResidence
 *         schema:
 *           type: string
 *       - in: query
 *         name: ward
 *         schema:
 *           type: string
 *       - in: query
 *         name: community
 *         schema:
 *           type: string
 *       - in: query
 *         name: register
 *         schema:
 *           type: string
 *       - in: query
 *         name: payment_cycle
 *         required: false
 *         schema:
 *           type: integer
 *           minimum: 1
 *           example: 2
 *         description: |
 *           Optional. When set, only rows **eligible for this payment round** are returned (and `beneficiary_stat` reflects this cohort).
 *           Round **1** = first payment (`paidCycle` 0 or null). Round **N** (N≥2) = only interventions where `paidCycle === N-1` (e.g. **2** = people who already received the first payment and are due for the second). Combine with `stateOfResidence` and other filters as needed.
 *       - in: query
 *         name: fetchType
 *         schema:
 *           type: string
 *           enum: [partial, full]
 *         description: partial returns paginated results; full returns all matching records at once
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *         description: Page number
 *       - in: query
 *         name: paginate
 *         schema:
 *           type: integer
 *           minimum: 1
 *         description: Items per page
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [createdAt, updatedAt, fullName, telephoneNo, bankName, accountNo, beneficiaryId, legacyId]
 *         description: Sort field
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *         description: Sort order
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Relief beneficiaries fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     reliefId:
 *                       type: integer
 *                       example: 37
 *                     beneficiary_stat:
 *                       type: object
 *                       description: Aggregate counts for the current query scope; when `payment_cycle` was sent, totals match that eligibility filter only
 *                       properties:
 *                         totalBeneficiaries:
 *                           type: integer
 *                         totalVerified:
 *                           type: integer
 *                         totalAmountPaid:
 *                           type: number
 *                         payment_cycle:
 *                           type: integer
 *                           description: Echoed when the request used `payment_cycle` (which round the stats apply to)
 *                     beneficiaries:
 *                       type: array
 *                       items:
 *                         type: object
 *                         description: BeneficiaryIntervention rows; each includes **paidCycle** and **total_amount_paid** from the model
 *                     pagination:
 *                       type: object
 *                       properties:
 *                         limit:
 *                           type: integer
 *                         page:
 *                           type: integer
 *                         totalResults:
 *                           type: integer
 *                         totalPages:
 *                           type: integer
 *   post:
 *     summary: Add existing beneficiaries to a relief
 *     description: Add one or more existing beneficiaries to a relief. Beneficiaries that are already linked will be skipped.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *         description: The ID of the relief
 *         example: 1
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - beneficiaryIds
 *             properties:
 *               beneficiaryIds:
 *                 type: array
 *                 items:
 *                   type: integer
 *                 minItems: 1
 *                 description: Array of beneficiary IDs to add to the relief
 *                 example: [1, 2, 3, 4, 5, 6, 7]
 *           example:
 *             beneficiaryIds: [1, 2, 3, 4, 5, 6, 7]
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Successfully added 5 beneficiary(ies) to relief. 2 were already linked.
 *                 data:
 *                   type: object
 *                   properties:
 *                     totalRequested:
 *                       type: integer
 *                       description: Total number of beneficiary IDs requested
 *                       example: 7
 *                     alreadyLinked:
 *                       type: integer
 *                       description: Number of beneficiaries that were already linked
 *                       example: 2
 *                     newlyLinked:
 *                       type: integer
 *                       description: Number of beneficiaries newly linked
 *                       example: 5
 *                     skipped:
 *                       type: integer
 *                       description: Number of beneficiaries skipped (already linked)
 *                       example: 2
 *       "400":
 *         $ref: '#/components/responses/BadRequest'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "403":
 *         description: Relief is suspended
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       "404":
 *         description: Relief not found or some beneficiaries not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */