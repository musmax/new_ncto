const express = require('express');
const auth = require('../../middlewares/auth');
const validate = require('../../middlewares/validate');
const { grmComplaintValidation } = require('../../validations');
const { grmComplaintController } = require('../../controllers');

const router = express.Router();

router
  .route('/')
  .get(auth(), validate(grmComplaintValidation.fetchAllComplaints), grmComplaintController.fetchAllComplaints)
  .post(auth(), validate(grmComplaintValidation.createComplaint), grmComplaintController.createComplaint);

router.get('/statuses', grmComplaintController.getStatuses);

router.get(
  '/counts',
  auth(),
  validate(grmComplaintValidation.getStatusCounts),
  grmComplaintController.getStatusCounts
);

router
  .route('/:complaintId')
  .get(auth(), validate(grmComplaintValidation.fetchComplaintById), grmComplaintController.fetchComplaintById)
  .patch(auth(), validate(grmComplaintValidation.updateComplaintById), grmComplaintController.updateComplaintById)
  .delete(auth(), validate(grmComplaintValidation.deleteComplaintById), grmComplaintController.deleteComplaintById);

module.exports = router;

/**
 * @swagger
 * /grm/complaints:
 *   get:
 *     summary: List GRM complaints
 *     tags: [GRM]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: title
 *         schema:
 *           type: string
 *       - in: query
 *         name: issueTrackerId
 *         schema:
 *           type: string
 *         example: GRM-26-DC88A3
 *       - in: query
 *         name: complainantName
 *         schema:
 *           type: string
 *       - in: query
 *         name: nidhh
 *         schema:
 *           type: string
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [open, closed, in-progress, deleted]
 *       - in: query
 *         name: startDate
 *         schema:
 *           type: string
 *           format: date
 *       - in: query
 *         name: endDate
 *         schema:
 *           type: string
 *           format: date
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *       - in: query
 *         name: paginate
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
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: GRM complaints fetched successfully
 *                 data:
 *                   $ref: '#/components/schemas/GrmComplaintListData'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *   post:
 *     summary: "Step 2 — Log another complaint (return visit)"
 *     description: |
 *       For someone who already has an **issue_tracker_id**. New walk-ins should use **POST /grm/issues** instead.
 *     tags: [GRM]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/GrmComplaintCreateBody'
 *     responses:
 *       "201":
 *         description: Complaint created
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
 *                   example: GRM complaint created successfully
 *                 data:
 *                   $ref: '#/components/schemas/GrmComplaintCreateData'
 *       "400":
 *         $ref: '#/components/responses/Unauthorized'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 */

/**
 * @swagger
 * /grm/complaints/statuses:
 *   get:
 *     summary: List complaint statuses (public)
 *     tags: [GRM]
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
 *                   example: GRM complaint statuses retrieved successfully
 *                 data:
 *                   $ref: '#/components/schemas/GrmStatusesData'
 */

/**
 * @swagger
 * /grm/complaints/counts:
 *   get:
 *     summary: Count complaints by status
 *     tags: [GRM]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: startDate
 *         schema:
 *           type: string
 *           format: date
 *       - in: query
 *         name: endDate
 *         schema:
 *           type: string
 *           format: date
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
 *                   example: GRM complaint status counts retrieved successfully
 *                 data:
 *                   $ref: '#/components/schemas/GrmStatusCountsData'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 */

/**
 * @swagger
 * /grm/complaints/{complaintId}:
 *   get:
 *     summary: Get complaint by ID (includes related complaints on same issue)
 *     tags: [GRM]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: complaintId
 *         required: true
 *         schema:
 *           type: integer
 *         example: 1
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
 *                   example: GRM complaint fetched successfully
 *                 data:
 *                   $ref: '#/components/schemas/GrmIssue'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 *   patch:
 *     summary: Update complaint
 *     tags: [GRM]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: complaintId
 *         required: true
 *         schema:
 *           type: integer
 *         example: 1
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/GrmComplaintUpdateBody'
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
 *                   example: GRM complaint updated successfully
 *                 data:
 *                   $ref: '#/components/schemas/GrmIssue'
 *       "400":
 *         $ref: '#/components/responses/Unauthorized'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 *   delete:
 *     summary: Soft-delete complaint (status = deleted)
 *     tags: [GRM]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: complaintId
 *         required: true
 *         schema:
 *           type: integer
 *         example: 1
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
 *                   example: GRM complaint deleted successfully
 *                 data:
 *                   $ref: '#/components/schemas/GrmIssue'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 */
