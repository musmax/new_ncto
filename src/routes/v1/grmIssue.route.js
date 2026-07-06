const express = require('express');
const auth = require('../../middlewares/auth');
const validate = require('../../middlewares/validate');
const { grmIssueValidation } = require('../../validations');
const { grmIssueController } = require('../../controllers');

const router = express.Router();

router
  .route('/')
  .post(auth(), validate(grmIssueValidation.createIssue), grmIssueController.createIssue);

router
  .route('/:trackerId')
  .get(auth(), validate(grmIssueValidation.fetchIssueByTrackerId), grmIssueController.fetchIssueByTrackerId)
  .patch(auth(), validate(grmIssueValidation.updateIssueByTrackerId), grmIssueController.updateIssueByTrackerId);

module.exports = router;

/**
 * @swagger
 * tags:
 *   name: GRM
 *   description: GRM — issue (parent profile) and complaints (sub-entries)
 */

/**
 * @swagger
 * /grm/issues:
 *   post:
 *     summary: "Step 1 — Register issue + first complaint (new walk-in)"
 *     description: |
 *       One call for a **new** person: creates the parent issue profile, auto-generates **issue_tracker_id**,
 *       and logs the **first complaint** in the same request.
 *       For **return visits**, use **POST /grm/complaints** with the existing tracker ID only.
 *     tags: [GRM]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/GrmIssueRegisterBody'
 *     responses:
 *       "201":
 *         description: Issue profile + first complaint created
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
 *                   example: GRM issue and first complaint created successfully
 *                 data:
 *                   $ref: '#/components/schemas/GrmIssueByTrackerResponse'
 *       "400":
 *         $ref: '#/components/responses/Unauthorized'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 */

/**
 * @swagger
 * /grm/issues/{trackerId}:
 *   get:
 *     summary: Get issue profile and all complaints
 *     tags: [GRM]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: trackerId
 *         required: true
 *         schema:
 *           type: string
 *         example: GRM-26-DC88A3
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
 *                   example: GRM issue retrieved successfully
 *                 data:
 *                   $ref: '#/components/schemas/GrmIssueByTrackerResponse'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 *   patch:
 *     summary: Update issue (parent) profile
 *     tags: [GRM]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: trackerId
 *         required: true
 *         schema:
 *           type: string
 *         example: GRM-26-DC88A3
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/GrmIssueProfileUpdateBody'
 *           example:
 *             complainant_name: Musa Ibrahim
 *             complainant_email: musa.updated@example.com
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
 *                   example: GRM issue updated successfully
 *                 data:
 *                   $ref: '#/components/schemas/GrmIssueByTrackerResponse'
 *       "400":
 *         $ref: '#/components/responses/Unauthorized'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 */
