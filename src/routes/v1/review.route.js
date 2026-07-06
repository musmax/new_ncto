const express = require('express');
const auth = require('../../middlewares/auth');
const validate = require('../../middlewares/validate');
const { reviewValidation } = require('../../validations');
const { reviewController } = require('../../controllers');

const router = new express.Router();

router
  .route('/')
  .get(validate(reviewValidation.fetchAllReviews), reviewController.fetchAllReviews)
  .post(
    auth('reliefs.manage'),
    validate(reviewValidation.createReview),
    reviewController.createReview
  );
// .post(

//   auth('relief.manage'),
//   validate(reviewValidation.createReview),
//   reviewController.createReview
// );

router
  .route('/:reviewId')
  .get(validate(reviewValidation.fetchReviewById), reviewController.fetchReviewById)
  .patch(
    auth(),
    validate(reviewValidation.updateReviewById),
    reviewController.updateReviewById
  )
  .delete(
    auth(),
    validate(reviewValidation.deleteReviewById),
    reviewController.deleteReviewById
  );

module.exports = router;

/**
 * @swagger
 * tags:
 *   name: Reviews
 *   description: Review management
 */

/**
 * @swagger
 * /reviews:
 *   get:
 *     summary: Get all reviews
 *     description: List all reviews.
 *     tags: [Reviews]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: verdict
 *         schema:
 *           type: string
 *           enum: [approved, rejected]
 *         description: Filter by verdict
 *       - in: query
 *         name: userId
 *         schema:
 *           type: integer
 *         description: Filter by user id
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [createdAt, updatedAt, verdict]
 *         description: Field used for sorting, defaults to createdAt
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
 *           type: number
 *         description: Page number
 *       - in: query
 *         name: paginate
 *         schema:
 *           type: integer
 *           minimum: 1
 *         default: 25
 *         description: Items per page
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
 *                   example: Reviews fetched successfully
 *                 data:
 *                   $ref: '#/components/schemas/ReviewList'
 *   post:
 *     summary: Create a review
 *     description: Only admins can create a review.
 *     tags: [Reviews]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ReviewCreateBody'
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
 *                   example: Review created successfully
 *                 data:
 *                   $ref: '#/components/schemas/Review'
 */

/**
 * @swagger
 * /reviews/{id}:
 *   get:
 *     summary: Get a review
 *     description: Get a single review by ID.
 *     tags: [Reviews]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Review id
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
 *                   example: Review fetched successfully
 *                 data:
 *                   $ref: '#/components/schemas/Review'
 *   patch:
 *     summary: Update review
 *     description: Only admins can update a review.
 *     tags: [Reviews]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Review id
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Review'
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
 *                   example: Review updated successfully
 *   delete:
 *     summary: Delete review
 *     description: Only admins can delete a review.
 *     tags: [Reviews]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Review id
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
 *                   example: Review deleted successfully
 *
 */


