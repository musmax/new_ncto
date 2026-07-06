const express = require('express');
const auth = require('../../middlewares/auth');
const validate = require('../../middlewares/validate');
const { tagUploadValidation } = require('../../validations');
const { tagUploadController } = require('../../controllers');
const uploadApprovedPayment = require('../../config/multerApprovedPayment');

const router = express.Router();

router
  .route('/upload')
  .post(
    auth(),
    uploadApprovedPayment.single('file'),
    validate(tagUploadValidation.upload),
    tagUploadController.upload
  );

router
  .route('/breakdown')
  .get(auth(), validate(tagUploadValidation.getBreakdown), tagUploadController.getBreakdown);

router.route('/tags').get(auth(), validate(tagUploadValidation.listTags), tagUploadController.listTags);

/** Preferred: status by tag, not Bull jobId */
router.route('/status').get(auth(), validate(tagUploadValidation.getStatus), tagUploadController.getStatus);

router
  .route('/jobs')
  .get(auth(), validate(tagUploadValidation.getAllJobs), tagUploadController.getAllJobs)
  .delete(auth(), validate(tagUploadValidation.clearJobs), tagUploadController.clearJobs);

router
  .route('/tag')
  .delete(auth(), validate(tagUploadValidation.deleteTag), tagUploadController.deleteTag);

router
  .route('/jobs/:jobId')
  .get(auth(), validate(tagUploadValidation.getJobStatus), tagUploadController.getJobStatus)
  .post(auth(), validate(tagUploadValidation.retryJob), tagUploadController.retryJob)
  .delete(auth(), validate(tagUploadValidation.deleteJob), tagUploadController.deleteJob);

module.exports = router;

/**
 * @swagger
 * tags:
 *   name: tag_upload
 *   description: Payment cohort tag uploads (approved beneficiaries, paidCycle, breakdown)
 */

/**
 * @swagger
 * /tag-upload/upload:
 *   post:
 *     summary: Upload approved beneficiaries for a tag
 *     description: |
 *       Registers a unique **tag** per relief (409 if tag already exists), then queues background processing.
 *       Poll status with **GET /tag-upload/status** using `reliefId` + `tag` (not jobId).
 *     tags: [tag_upload]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required:
 *               - file
 *               - reliefId
 *               - tag
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *               reliefId:
 *                 type: integer
 *                 example: 37
 *               tag:
 *                 type: string
 *                 description: Unique tag per relief (e.g. worldbank-001)
 *                 example: worldbank-001
 *     responses:
 *       "202":
 *         description: Accepted
 *       "409":
 *         description: Tag already exists for this relief
 */

/**
 * @swagger
 * /tag-upload/status:
 *   get:
 *     summary: Get upload status by tag
 *     description: Preferred over /jobs/{jobId}. Use reliefId + tag.
 *     tags: [tag_upload]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *       - in: query
 *         name: tag
 *         required: true
 *         schema:
 *           type: string
 *           example: worldbank-001
 *     responses:
 *       "200":
 *         description: OK
 */

/**
 * @swagger
 * /tag-upload/breakdown:
 *   get:
 *     summary: State × tranche breakdown for a tag
 *     tags: [tag_upload]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *       - in: query
 *         name: tag
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       "200":
 *         description: OK
 */

/**
 * @swagger
 * /tag-upload/tags:
 *   get:
 *     summary: List registered payment tags for a relief
 *     tags: [tag_upload]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       "200":
 *         description: OK
 */

/**
 * @swagger
 * /tag-upload/jobs:
 *   get:
 *     summary: List tag uploads (from payment_tags registry)
 *     tags: [tag_upload]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: reliefId
 *         schema:
 *           type: integer
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [queued, active, completed, failed]
 *     responses:
 *       "200":
 *         description: OK
 *   delete:
 *     summary: Bulk-clear tag upload jobs for a relief
 *     description: |
 *       Removes matching rows from payment_tags and deletes linked Bull jobs.
 *       Default clears queued, failed, and completed (not active). Use status=active or force=true for running jobs.
 *     tags: [tag_upload]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           example: queued,failed,completed
 *       - in: query
 *         name: force
 *         schema:
 *           type: boolean
 *           default: false
 *     responses:
 *       "200":
 *         description: OK
 */

/**
 * @swagger
 * /tag-upload/tag:
 *   delete:
 *     summary: Clear one tag upload (by reliefId + tag)
 *     description: Removes the payment tag registry entry and Bull job so the same tag can be uploaded again.
 *     tags: [tag_upload]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *       - in: query
 *         name: tag
 *         required: true
 *         schema:
 *           type: string
 *       - in: query
 *         name: force
 *         schema:
 *           type: boolean
 *           default: false
 *     responses:
 *       "200":
 *         description: OK
 *       "409":
 *         description: Job is still running (use force=true)
 */

/**
 * @swagger
 * /tag-upload/jobs/{jobId}:
 *   get:
 *     summary: Get status by Bull jobId (legacy)
 *     description: Prefer GET /tag-upload/status with reliefId + tag.
 *     tags: [tag_upload]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: jobId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       "200":
 *         description: OK
 */
