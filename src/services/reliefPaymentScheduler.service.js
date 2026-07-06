const httpStatus = require('http-status');
const { Op, QueryTypes } = require('sequelize');
const userService = require('./user.service');
const { ReliefPaymentScheduler } = require('../models/reliefPaymentScheduler.model');
const { PaymentApproval } = require('../models/payment_approval.model');
const { Beneficiary } = require('../models/beneficiary.model');
const ApiError = require('../utils/ApiError');
const { buildWhereCondition } = require('../utils/FilterSort');
const { Review } = require('../models/review.model');
const { User } = require('../models/user.model');
const { Role } = require('../models/role.model');
const logger = require('../config/logger');
const { sequelize } = require('../config/database');
const { paymentInitiationQueue } = require('../config/queue');

/**
 * Get default documentation from payment approval
 * @param {number} paymentApprovalId
 * @returns {Promise<object|null>}
 */
const getDefaultDocumentation = async (paymentApprovalId) => {
  const approval = await PaymentApproval.findByPk(paymentApprovalId, { attributes: ['documentation'] });
  return approval ? approval.documentation : null;
};

/**
 * Create a payment scheduler for a payment approval
 * @param {number} paymentApprovalId - Payment approval ID from route params
 * @param {Object} schedulerData
 * @param {string} schedulerData.title
 * @param {string} schedulerData.description
 * @param {string} schedulerData.payment_cycle
 * @param {Array<number>} schedulerData.beneficiaries
 * @param {number} userId - User creating the scheduler
 * @returns {Promise<ReliefPaymentScheduler>}
 */
const createPaymentScheduler = async (paymentApprovalId, schedulerData, userId) => {
  const { title, description, payment_cycle, beneficiaries, isDefaultDocumentation, amount_budgeted_for_payment } = schedulerData;

  // Verify payment approval exists and get relief
  const paymentApproval = await PaymentApproval.findByPk(paymentApprovalId, {
    include: [
      { association: 'relief', attributes: ['id', 'amountPerBenefactor'] },
      {
        association: 'approvedPaymentRequestBeneficiaries',
        attributes: ['id', 'surname', 'firstName', 'otherName', 'fullName', 'accountNo', 'accountName', 'bankName'],
        through: { attributes: [] },
        required: false,
      },
    ],
  });
  if (!paymentApproval) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Payment approval not found');
  }
  // reject if it has already been approved
  if (paymentApproval.status !== 'approved') {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Only approved payment approvals can be used to create a payment scheduler');
  }
  // check if scheduler already exists for this payment approval
  const existingScheduler = await ReliefPaymentScheduler.findOne({
    where: { paymentApprovalId },
  });
  if (existingScheduler) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'A payment scheduler already exists for this payment approval');
  }
  const relief = paymentApproval.relief;
  if (!relief) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Relief not found for this payment approval');
  }
  const reliefId = relief.id;

  let budgetedAmount = null;
  if (amount_budgeted_for_payment !== undefined) {
    budgetedAmount = amount_budgeted_for_payment;
  } else if (paymentApproval.approvedPaymentRequestBeneficiaries && paymentApproval.approvedPaymentRequestBeneficiaries.length > 0) {
    const totalBeneficiaries = paymentApproval.approvedPaymentRequestBeneficiaries.length;
    budgetedAmount = totalBeneficiaries * (relief.amountPerBenefactor || 0);
  }

  // // Verify all beneficiaries exist
  // if (beneficiaries && beneficiaries.length > 0) {
  //   const beneficiaryCount = await Beneficiary.count({
  //     where: { id: { [Op.in]: beneficiaries } },
  //   });
  //   if (beneficiaryCount !== beneficiaries.length) {
  //     throw new ApiError(httpStatus.BAD_REQUEST, 'One or more beneficiaries not found');
  //   }
  // }

  let documentation = null;
  if (isDefaultDocumentation) {
    documentation = paymentApproval.documentation;
  } else {
    documentation = schedulerData.documentation;
  }

  const scheduler = await ReliefPaymentScheduler.create({
    paymentApprovalId,
    title: paymentApproval.title,
    description,
    payment_cycle: paymentApproval.payment_cycle,
    userId,
    reliefId,
    documentation,
    amount_budgeted_for_payment: budgetedAmount,
    total_amount_paid_by_remita: 0,

  });

  // Update payment approval to indicate that a scheduler has been generated
  paymentApproval.hasScheduledGenerated = true;
  await paymentApproval.save();

  if (paymentApproval.approvedPaymentRequestBeneficiaries && paymentApproval.approvedPaymentRequestBeneficiaries.length > 0) {
    await scheduler.setBeneficiaries(paymentApproval.approvedPaymentRequestBeneficiaries);
  }

  // Notify Relief and Organization Managers about scheduler creation (Background)
  (async () => {
    try {
      const emailService = require('./email.service');
      const notificationService = require('./notification.service');
      const logger = require('../config/logger');

      // Find users with required permissions and remove duplicates
      const results = await Promise.all([
        userService.getUsersByPermission('payments.schedule_approve', relief.organizationId, relief.id),
        userService.getUsersByPermission('payments.approve', relief.organizationId),
        userService.getUsersByPermission('payments.accountant_review', relief.organizationId, relief.id),
        userService.getUsersByPermission('payments.auditor_review', relief.organizationId, relief.id),
      ]);
      const managers = Array.from(new Map(results.flat().map(m => [m.id, m])).values());

      if (managers.length > 0) {
        const notificationContent = `A new payment scheduler "${scheduler.title}" has been initiated.`;
        const notificationUrl = `/reliefs/${relief.id}`;
        const metadata = { schedulerId: scheduler.id };

        const notificationPromises = managers.map(async (manager) => {
          await notificationService.sendNotification(manager.id, notificationContent, notificationUrl, metadata);
          return emailService.sendTemplatedEmail(manager.email, 'Payment_Scheduler_Initiated', {
            firstName: manager.firstName,
            schedulerTitle: scheduler.title,
          });
        });

        await Promise.all(notificationPromises);
      }
    } catch (error) {
      console.error('Failed to send scheduler creation notifications:', error);
    }
  })();

  return fetchPaymentSchedulerById(scheduler.id);
};

/**
 * Fetch all payment schedulers with pagination and filtering
 * @param {Object} filter - Filter options (reliefId, userId, title, payment_cycle)
 * @param {Object} options - Pagination and sorting options
 * @returns {Promise<Object>}
 */
const fetchAllPaymentSchedulers = async (filter, options) => {
  const cleanFilter = Object.fromEntries(
    Object.entries(filter || {}).filter(([k, v]) => k !== 'isDeleted' && v != null && v !== '')
  );
  const filterWhere = buildWhereCondition(cleanFilter);
  const notDeletedApproval = {
    [Op.or]: [{ isDeleted: false }, { isDeleted: null }],
  };
  const where = {
    [Op.and]: [
      filterWhere,
      { [Op.or]: [{ isDeleted: false }, { isDeleted: null }] },
    ],
  };

  const { docs, pages, total } = await ReliefPaymentScheduler.paginate({
    where,
    ...options,
    order: [[options.sortBy, options.sortOrder]],
    include: [
      {
        association: 'paymentApproval',
        required: true,
        where: notDeletedApproval,
        include: [
          {
            association: 'approval_state',
          },
        ],
        // attributes: [],
        // include: [{
        //   association: 'relief',
        //   attributes: ['id', 'title', 'status', 'amount', 'currency'],
        // }],
      },
      {
        association: 'schedule_by',
        attributes: ['id', 'firstName', 'lastName', 'email'],
      },
      // {
      //   association: 'beneficiaries',
      //   attributes: ['id', 'surname', 'firstName', 'otherName', 'fullName', 'accountNo', 'accountName', 'bankName'],
      //   through: {
      //     attributes: [],
      //   },
      // },
    ],
  });

  docs.forEach((s) => {
    if (s.paymentApproval?.relief) {
      s.setDataValue('relief', s.paymentApproval.relief);
    }
  });

  return {
    schedulers: docs,
    pagination: {
      limit: options.paginate,
      page: options.page,
      totalResults: total,
      totalPages: pages,
    },
  };
};

/**
 * Fetch a payment scheduler by ID
 * @param {number} schedulerId
 * @returns {Promise<ReliefPaymentScheduler>}
 */
const fetchPaymentSchedulerById = async (schedulerId) => {
  const scheduler = await ReliefPaymentScheduler.findByPk(schedulerId, {
    include: [
      {
        association: 'paymentApproval',
        attributes: [],
        include: [{
          association: 'relief',
          attributes: ['id', 'title', 'status', 'amount', 'currency', 'paymentMethod', 'paymentMechanism'],
        }],
      },
      {
        association: 'schedule_by',
        attributes: ['id', 'firstName', 'lastName', 'email'],
      },
      // {
      //   association: 'beneficiaries',
      //   attributes: ['id', 'surname', 'firstName', 'otherName', 'fullName', 'accountNo', 'accountName', 'bankName'],
      //   through: {
      //     attributes: [],
      //   },
      // },
    ],
  });

  if (!scheduler) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Payment scheduler not found');
  }

  if (scheduler.paymentApproval?.relief) {
    scheduler.setDataValue('relief', scheduler.paymentApproval.relief);
  }
  return scheduler;
};

/**
 * Track a payment scheduler view
 * Sets hasBeenViewAtleastOnce to true and increments viewCount
 * @param {number} schedulerId
 * @returns {Promise<ReliefPaymentScheduler>}
 */
const trackPaymentSchedulerView = async (schedulerId) => {
  const scheduler = await ReliefPaymentScheduler.findByPk(schedulerId);
  if (!scheduler) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Payment scheduler not found');
  }

  // Increment viewCount atomically
  await ReliefPaymentScheduler.increment('viewCount', {
    by: 1,
    where: { id: schedulerId },
  });

  // Mark as viewed at least once (only if not already)
  if (!scheduler.hasBeenViewAtleastOnce) {
    scheduler.hasBeenViewAtleastOnce = true;
    await scheduler.save();
  }

  return fetchPaymentSchedulerById(schedulerId);
};


/**
 * Submit a payment scheduler for review - moves to awaiting-approval
 * Only allowed when status is 'pending' or 'rejected' (after edits)
 * @param {number} schedulerId
 * @returns {Promise<ReliefPaymentScheduler>}
 */
const submitPaymentScheduler = async (schedulerId) => {
  const scheduler = await ReliefPaymentScheduler.findByPk(schedulerId);
  if (!scheduler) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Payment scheduler not found');
  }
  const allowedStatuses = ['pending', 'rejected'];
  if (!allowedStatuses.includes(scheduler.status)) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `Scheduler cannot be submitted. Current status: ${scheduler.status}. Only pending or rejected schedulers can be submitted.`
    );
  }
  scheduler.status = 'awaiting-approval';
  await scheduler.save();

  // Notify Managers (Background)
  try {
    const emailService = require('./email.service');
    const notificationService = require('./notification.service');

    // Get relief to find organizationId
    const approval = await PaymentApproval.findByPk(scheduler.paymentApprovalId, {
      include: [{ association: 'relief', attributes: ['id', 'organizationId'] }],
    });

    if (approval && approval.relief) {
      // Find managers with 'payments.schedule_approve', 'payments.accountant_review', and 'payments.auditor_review' permissions
      const results = await Promise.all([
        userService.getUsersByPermission('payments.schedule_approve', approval.relief.organizationId, approval.relief.id),
        userService.getUsersByPermission('payments.accountant_review', approval.relief.organizationId, approval.relief.id),
        userService.getUsersByPermission('payments.auditor_review', approval.relief.organizationId, approval.relief.id),
      ]);
      const managers = Array.from(new Map(results.flat().map((m) => [m.id, m])).values());

      if (managers && managers.length > 0) {
        const notificationContent = `A new payment scheduler "${scheduler.title}" has been submitted and is pending your review.`;
        const notificationUrl = `/reliefs/${approval.relief.id}`;
        const metadata = { schedulerId: scheduler.id };

        const notificationPromises = managers.map(async (manager) => {
          await notificationService.sendNotification(manager.id, notificationContent, notificationUrl, metadata);
          return emailService.sendTemplatedEmail(manager.email, 'Payment_Scheduler_Submitted', {
            firstName: manager.firstName,
            schedulerTitle: scheduler.title,
          });
        });

        Promise.all(notificationPromises).catch((error) => {
          logger.error('Failed to send payment scheduler submission notifications:', error);
        });
      }
    }
  } catch (notificationError) {
    logger.error('Failed to initiate payment scheduler submission notifications:', notificationError);
  }
  return fetchPaymentSchedulerById(schedulerId);
};

/**
 * Update a payment scheduler
 * @param {number} schedulerId - Scheduler ID
 * @param {Object} updateBody - Fields to update (title, description, payment_cycle, beneficiaries, documentation, isDefaultDocumentation)
 * @returns {Promise<ReliefPaymentScheduler>}
 */
const updatePaymentScheduler = async (schedulerId, updateBody) => {
  const scheduler = await ReliefPaymentScheduler.findByPk(schedulerId);
  if (!scheduler) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Payment scheduler not found');
  }
  const nonEditableStatuses = ['awaiting-approval', 'approved'];
  if (nonEditableStatuses.includes(scheduler.status)) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `Scheduler cannot be edited. Current status: ${scheduler.status}. Only pending or rejected schedulers can be edited.`
    );
  }

  const { title, description, payment_cycle, beneficiaries, isDefaultDocumentation, documentation, amount_budgeted_for_payment } = updateBody;

  if (title !== undefined) scheduler.title = title;
  if (description !== undefined) scheduler.description = description;
  if (payment_cycle !== undefined) scheduler.payment_cycle = payment_cycle;
  if (isDefaultDocumentation !== undefined) scheduler.isDefaultDocumentation = isDefaultDocumentation;

  if (isDefaultDocumentation === true) {
    scheduler.documentation = await getDefaultDocumentation(scheduler.paymentApprovalId);
  } else if (documentation !== undefined) {
    scheduler.documentation = documentation;
  }

  if (amount_budgeted_for_payment !== undefined) {
    scheduler.amount_budgeted_for_payment = amount_budgeted_for_payment;
  }

  await scheduler.save();

  if (beneficiaries && Array.isArray(beneficiaries)) {
    const beneficiaryCount = await Beneficiary.count({
      where: { id: { [Op.in]: beneficiaries } },
    });
    if (beneficiaryCount !== beneficiaries.length) {
      throw new ApiError(httpStatus.BAD_REQUEST, 'One or more beneficiaries not found');
    }
    await scheduler.setBeneficiaries(beneficiaries);
  }

  return fetchPaymentSchedulerById(schedulerId);
};

/**
 * Review a payment scheduler (approve or reject)
 * @param {number} schedulerId - Scheduler ID
 * @param {Object} reviewBody - { verdict, reason }
 * @param {number} userId - ID of the user performing the review
 * @returns {Promise<ReliefPaymentScheduler>}
 */
const reviewPaymentScheduler = async (schedulerId, reviewBody, userId) => {
  const scheduler = await ReliefPaymentScheduler.findByPk(schedulerId, {
    include: [{
      association: 'paymentApproval',
      include: [{ association: 'relief', attributes: ['id'] }]
    }],
  });
  if (!scheduler) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Payment scheduler not found');
  }
  if (scheduler.status !== 'awaiting-approval') {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `Scheduler is not awaiting approval. Current status: ${scheduler.status}`
    );
  }

  if (!scheduler.hasAuditorReview && !scheduler.hasAccountantReview) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Scheduler has not been reviewed by an auditor or an accountant');
  }

  const { verdict, reason } = reviewBody;

  const reliefId = scheduler.paymentApproval?.relief?.id || scheduler.reliefId;
  await Review.create({
    verdict,
    reason,
    type: 'internal',
    reliefPaymentSchedulerId: schedulerId,
    schedulerReviewerId: userId,
    userId, // DB column requires a value; reviewer is the same user
    reliefId,
  });

  scheduler.status = verdict;
  scheduler.hasUndergoneFinalReview = true;
  await scheduler.save();

  // Notify Creator (Background)
  try {
    const emailService = require('./email.service');
    const notificationService = require('./notification.service');

    const creator = await User.findByPk(scheduler.userId);
    if (creator) {
      const notificationContent = `Your payment scheduler "${scheduler.title}" has been ${verdict}.`;
      const notificationUrl = `/reliefs/${reliefId}`;
      const metadata = { schedulerId: schedulerId };

      await notificationService.sendNotification(creator.id, notificationContent, notificationUrl, metadata);
      emailService.sendTemplatedEmail(creator.email, 'Payment_Scheduler_Reviewed', {
        firstName: creator.firstName,
        schedulerTitle: scheduler.title,
        verdict: verdict,
      }).catch((error) => {
        logger.error('Failed to send payment scheduler review email:', error);
      });
    }
  } catch (notificationError) {
    logger.error('Failed to initiate payment scheduler review notifications:', notificationError);
  }

  return fetchPaymentSchedulerById(schedulerId);
};

/**
 * Schedulers marked initiated but real_relief_request_payments vs new_payments counts disagree.
 * Optionally set hasPaymentInitialised=false so POST .../payments/initiate can run again.
 * @param {{ apply?: boolean }} options - apply=true (default) performs the reset
 * @returns {Promise<{ mismatches: Array, resetCount: number, apply: boolean }>}
 */
const resetPaymentSchedulerInitiationMismatches = async (options = {}) => {
  const apply = options.apply !== false;

  const sql = `
SELECT
  rps.id AS schedulerId,
  rps.payment_cycle AS paymentCycle,
  COUNT(DISTINCT rrrp.realBeneficiaryId) AS expectedCount,
  COUNT(DISTINCT np.realBeneficiaryId) AS actualCount,
  (COUNT(DISTINCT rrrp.realBeneficiaryId) - COUNT(DISTINCT np.realBeneficiaryId)) AS missingCount
FROM relief_payment_schedulers rps
INNER JOIN payment_approvals pa ON pa.id = rps.paymentApprovalId
INNER JOIN real_relief_request_payments rrrp ON rrrp.paymentApprovalId = pa.id
LEFT JOIN new_payments np
  ON np.schedulerId = rps.id
  AND np.realBeneficiaryId = rrrp.realBeneficiaryId
  AND np.payment_cycle = rps.payment_cycle
WHERE rps.hasPaymentInitialised = 1
  AND (rps.isDeleted = 0 OR rps.isDeleted IS NULL)
  AND rps.deletedAt IS NULL
GROUP BY rps.id, rps.payment_cycle
HAVING (COUNT(DISTINCT rrrp.realBeneficiaryId) - COUNT(DISTINCT np.realBeneficiaryId)) > 0
ORDER BY missingCount DESC
`;

  const raw = await sequelize.query(sql, { type: QueryTypes.SELECT });
  const mismatches = raw.map((row) => ({
    schedulerId: Number(row.schedulerId),
    paymentCycle: Number(row.paymentCycle),
    expectedCount: Number(row.expectedCount) || 0,
    actualCount: Number(row.actualCount) || 0,
    missingCount: Number(row.missingCount) || 0,
  }));

  let resetCount = 0;
  const schedulerIds = [...new Set(mismatches.map((m) => m.schedulerId))];
  let bullJobsRemoved = 0;

  if (apply && mismatches.length) {
    const [affected] = await ReliefPaymentScheduler.update(
      { hasPaymentInitialised: false },
      { where: { id: { [Op.in]: schedulerIds } } }
    );
    resetCount = affected;
    logger.warn(
      `[resetPaymentSchedulerInitiationMismatches] cleared hasPaymentInitialised for ${schedulerIds.length} scheduler(s), mismatchRows=${mismatches.length}`
    );

    // Same jobId as payment.service.js — stale "completed" jobs block re-initiate; remove so next POST adds fresh work.
    const seenJobKeys = new Set();
    for (const row of mismatches) {
      const jobId = `initiate-relief-payments:${row.schedulerId}:cycle:${row.paymentCycle}`;
      if (seenJobKeys.has(jobId)) continue;
      seenJobKeys.add(jobId);
      try {
        const bullJob = await paymentInitiationQueue.getJob(jobId);
        if (bullJob) {
          await bullJob.remove();
          bullJobsRemoved += 1;
          logger.info(`[resetPaymentSchedulerInitiationMismatches] removed bull job jobId=${jobId}`);
        }
      } catch (e) {
        logger.warn(
          `[resetPaymentSchedulerInitiationMismatches] could not remove bull job jobId=${jobId} err=${e.message}`
        );
      }
    }
  }

  return {
    apply,
    resetCount,
    bullJobsRemoved,
    mismatches,
    schedulerIds,
    hasPaymentInitialisedCleared: apply && mismatches.length > 0,
  };
};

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

