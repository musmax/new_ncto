const express = require('express');
const auth = require('../../middlewares/auth');
const validate = require('../../middlewares/validate');
const { reliefSponsorValidation } = require('../../validations');
const { reliefSponsorController } = require('../../controllers');

const router = express.Router();

router
  .route('/')
  .get(validate(reliefSponsorValidation.fetchAllSponsors), reliefSponsorController.fetchAllSponsors)
  .post(
    auth(),
    validate(reliefSponsorValidation.createSponsor),
    reliefSponsorController.createSponsor
  );
  // .post(
  //   auth('relief.manage'),
  //   validate(reliefSponsorValidation.createSponsor),
  //   reliefSponsorController.createSponsor
  // );

router
  .route('/:sponsorId')
  .get(validate(reliefSponsorValidation.fetchSponsorById), reliefSponsorController.fetchSponsorById)
  .patch(
    auth(),
    validate(reliefSponsorValidation.updateSponsorById),
    reliefSponsorController.updateSponsorById
  )
  .delete(
    auth(),
    validate(reliefSponsorValidation.deleteSponsorById),
    reliefSponsorController.deleteSponsorById
  );

module.exports = router;

/**
 * @swagger
 * tags:
 *   name: Sponsors
 *   description: Relief sponsor management
 */

/**
 * @swagger
 * /sponsors:
 *   get:
 *     summary: Get all sponsors
 *     description: All users can get list of sponsors.
 *     tags: [Sponsors]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: title
 *         schema:
 *           type: string
 *         description: Sponsor title
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [createdAt, updatedAt, title]
 *         description: default to createdAt
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *         default: asc
 *         description: sort order ascending and descending.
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
 *         description: Maximum number of sponsors.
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
 *                   example: Sponsors fetched successfully
 *                 data:
 *                   $ref: '#/components/schemas/ReliefSponsorList'
 *   post:
 *     summary: Create a sponsor
 *     description: Only admins can create a sponsor.
 *     tags: [Sponsors]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ReliefSponsor'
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
 *                   example: Sponsor created successfully
 *                 data:
 *                   $ref: '#/components/schemas/ReliefSponsor'
 */

/**
 * @swagger
 * /sponsors/{id}:
 *   get:
 *     summary: Get a sponsor
 *     description: Get a sponsor by ID.
 *     tags: [Sponsors]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Sponsor id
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
 *                   example: Sponsor fetched successfully
 *                 data:
 *                   $ref: '#/components/schemas/ReliefSponsor'
 *   patch:
 *     summary: Update sponsor
 *     description: Only admins can update a sponsor.
 *     tags: [Sponsors]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Sponsor id
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ReliefSponsor'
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
 *                   example: Sponsor updated successfully
 *   delete:
 *     summary: Delete sponsor
 *     description: Only admins can delete a sponsor.
 *     tags: [Sponsors]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Sponsor id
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
 *                   example: Sponsor deleted successfully
 *
 */


