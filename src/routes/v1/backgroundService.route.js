const express = require('express');
const auth = require('../../middlewares/auth');
const validate = require('../../middlewares/validate');
const { backgroundServiceValidation } = require('../../validations');
const { backgroundServiceController } = require('../../controllers');
const upload = require('../../config/multer');

const router = express.Router();

router
  .route('/upload/beneficiaries')
  .post(
    auth(),
    upload.single('file'),
    validate(backgroundServiceValidation.uploadBeneficiaryFile),
    backgroundServiceController.uploadBeneficiaryFile
  );

router
  .route('/jobs')
  .get(
    auth(),
    validate(backgroundServiceValidation.getAllJobs),
    backgroundServiceController.getAllJobs
  );

router
  .route('/jobs/:jobId')
  .get(
    auth(),
    validate(backgroundServiceValidation.getJobStatus),
    backgroundServiceController.getJobStatus
  )
  .post(
    auth(),
    validate(backgroundServiceValidation.retryJob),
    backgroundServiceController.retryJob
  )
  .delete(
    auth(),
    validate(backgroundServiceValidation.deleteJob),
    backgroundServiceController.deleteJob
  );

module.exports = router;

/**
 * @swagger
 * tags:
 *   name: Background Services
 *   description: Background service management for processing large files
 */

/**
 * @swagger
 * /background-services/upload/beneficiaries:
 *   post:
 *     summary: Upload beneficiaries Excel file
 *     description: Upload an Excel file containing beneficiaries for a specific relief. The file will be processed in the background, and beneficiaries will be filtered based on the relief's criteria and location metrics. Only matching beneficiaries will be linked to the relief.
 *     tags: [Background Services]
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
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *                 description: Excel file (.xlsx, .xls, or .csv) containing beneficiary data
 *               reliefId:
 *                 type: integer
 *                 description: ID of the relief to link beneficiaries to. Beneficiaries will be filtered based on this relief's criteria and location metrics.
 *                 example: 1
 *               hasBeenVerified:
 *                 type: boolean
 *                 description: Whether all beneficiaries in the file are verified. If true, all beneficiaries will be marked as verified. If false or omitted, they will be marked as not verified.
 *                 example: false
 *     responses:
 *       "202":
 *         description: Accepted - File uploaded and job queued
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
 *                   example: File uploaded successfully. Processing started in background.
 *                 data:
 *                   type: object
 *                   properties:
 *                     jobId:
 *                       type: string
 *                       example: "123"
 *                     mediaId:
 *                       type: integer
 *                       example: 1
 *                     fileUrl:
 *                       type: string
 *                       example: "https://res.cloudinary.com/..."
 *                     status:
 *                       type: string
 *                       example: "queued"
 *       "400":
 *         description: Bad Request
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */

/**
 * @swagger
 * /background-services/jobs:
 *   get:
 *     summary: Get all background jobs
 *     description: Get list of all background jobs with optional filtering by status
 *     tags: [Background Services]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [completed, failed, active, waiting, delayed]
 *         description: Filter jobs by status
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *         default: 1
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *         default: 25
 *         description: Number of jobs per page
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
 *                   example: Jobs retrieved successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     jobs:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           jobId:
 *                             type: string
 *                           status:
 *                             type: string
 *                           progress:
 *                             type: number
 *                           result:
 *                             type: object
 *                           error:
 *                             type: string
 *                     pagination:
 *                       type: object
 */

/**
 * @swagger
 * /background-services/jobs/{jobId}:
 *   get:
 *     summary: Get job status
 *     description: Get the status and progress of a specific background job
 *     tags: [Background Services]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: jobId
 *         required: true
 *         schema:
 *           type: string
 *         description: Job ID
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
 *                   example: Job status retrieved successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     jobId:
 *                       type: string
 *                     status:
 *                       type: string
 *                       enum: [completed, failed, active, waiting, delayed]
 *                     progress:
 *                       type: number
 *                       minimum: 0
 *                       maximum: 100
 *                     result:
 *                       type: object
 *                       properties:
 *                         total:
 *                           type: integer
 *                         successful:
 *                           type: integer
 *                         failed:
 *                           type: integer
 *                         errors:
 *                           type: array
 *                     error:
 *                       type: string
 *                     createdAt:
 *                       type: string
 *                       format: date-time
 *                     processedAt:
 *                       type: string
 *                       format: date-time
 *                     finishedAt:
 *                       type: string
 *                       format: date-time
 *   post:
 *     summary: Retry failed job
 *     description: Retry a failed background job
 *     tags: [Background Services]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: jobId
 *         required: true
 *         schema:
 *           type: string
 *         description: Job ID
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
 *                   example: Job queued for retry
 *   delete:
 *     summary: Delete job
 *     description: Delete a background job
 *     tags: [Background Services]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: jobId
 *         required: true
 *         schema:
 *           type: string
 *         description: Job ID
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
 *                   example: Job deleted successfully
 */

