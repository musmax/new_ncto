const httpStatus = require('http-status');
const userService = require('./user.service');
const { Review } = require('../models/review.model');
const { Relief } = require('../models/relief.model');
const { sequelize } = require('../config/database');
const ApiError = require('../utils/ApiError');
const { buildWhereCondition } = require('../utils/FilterSort');
const { AdminReview } = require('../models/adminReview.model');
const { User } = require('../models/user.model');
const { Role } = require('../models/role.model');
const { Op } = require('sequelize');
const logger = require('../config/logger');
const { Organisation } = require('../models');

/**
 * Fetch all reviews
 */
const fetchAllReviews = async (filter, options) => {
  const { docs, pages, total } = await Review.paginate({
    where: buildWhereCondition({ ...filter }),
    ...options,
    order: [[options.sortBy, options.sortOrder]],
  });
  return {
    reviews: docs,
    pagination: {
      limit: options.paginate,
      page: options.page,
      totalResults: total,
      totalPages: pages,
    },
  };
};

/**
 * Fetch review by id
 */
const fetchReviewById = async (id) => {
  return Review.findByPk(id);
};

/**
 * Create review
 */
const createReview = async (reviewBody) => {
  const relief = await Relief.findByPk(reviewBody.reliefId);
  if (!relief) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Relief not found');
  }

  return sequelize.transaction(async (t) => {
    const review = await Review.create({ ...reviewBody }, { transaction: t });

    // Update relief status to match review verdict
    relief.status = reviewBody.verdict;
    await relief.save({ transaction: t });

    return review;
  });
};

/**
 * Update review by id
 */
const updateReviewById = async (reviewId, updateBody) => {
  const review = await fetchReviewById(reviewId);
  if (!review) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Review not found');
  }
  Object.assign(review, updateBody);
  await review.save();
  return review;
};

/**
 * Delete review by id
 */
const deleteReviewById = async (reviewId) => {
  const review = await fetchReviewById(reviewId);
  if (!review) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Review not found');
  }
  await review.destroy();
  return review;
};

/**
 * Create admin review for a relief
 * Updates ncto_approval_status based on verdict
 */
const createAdminReview = async (reliefId, reviewBody, userId) => {
    // const transaction = await sequelize.transaction();

  const { verdict, reason } = reviewBody;

  const relief = await Relief.findByPk(reliefId);
  if (!relief) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Relief not found');
  }

  if (relief.status !== 'approved') {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Relief must be approved by the organization before it can be reviewed by NCTO admin');
  }

  if (relief.ncto_approval_status === 'approved') {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Relief has already been approved by NCTO admin');
  }

  return sequelize.transaction(async (t) => {
    // Create review with type: 'external' for admin reviews
    const review = await AdminReview.create(
      {
        reliefId,
        userId,
        verdict,
        reason,
        type: 'external',
      },
      { transaction: t }
    );

    // Update relief's ncto_approval_status based on verdict
    relief.ncto_approval_status = verdict;
    if (verdict === 'approved') {
      relief.is_due_for_ncto_approval = false;
    }

    await relief.save({ transaction: t });

    // Recompute org flag after saving this relief (so it flips on first call)
    const dueCount = await Relief.count({
      where: {
        organizationId: relief.organizationId,
        status: 'approved',
        is_due_for_ncto_approval: true,
      },
      transaction: t,
    });
    await Organisation.update(
      { hasPendingReliefAwaitingNctoApproval: dueCount > 0 },
      { where: { id: relief.organizationId }, transaction: t }
    );

    // Notify Managers (Background)
    try {
      const emailService = require('./email.service');
      const notificationService = require('./notification.service');

      // Find managers with 'reliefs.manage' permission
      const managers = await userService.getUsersByPermission('reliefs.manage', relief.organizationId, relief.id);

      if (managers && managers.length > 0) {
        const notificationContent = `NCTO Admin has ${verdict} the relief intervention "${relief.title}".`;
        const notificationUrl = `/reliefs/${relief.id}`;

        const notificationPromises = managers.map(async (manager) => {
          await notificationService.sendNotification(manager.id, notificationContent, notificationUrl);
          return emailService.sendTemplatedEmail(manager.email, 'Relief_NCTO_Verdict', {
            firstName: manager.firstName,
            reliefTitle: relief.title,
            verdict: verdict,
            reason: reason || 'No reason provided',
          });
        });

        Promise.all(notificationPromises).catch((error) => {
          logger.error('Failed to send NCTO verdict notifications:', error);
        });
      }
    } catch (notificationError) {
      logger.error('Failed to initiate NCTO verdict notifications:', notificationError);
    }

    return review;
  });
};


/**
 * create accountant review for a relief
 */
const createAccountantReview = async (reliefId, reviewBody, userId) => {
  const { verdict, reason } = reviewBody;
  const relief = await Relief.findByPk(reliefId);
  if (!relief) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Relief not found');
  }

};

module.exports = {
  fetchAllReviews,
  fetchReviewById,
  createReview,
  updateReviewById,
  deleteReviewById,
  createAdminReview,
};


