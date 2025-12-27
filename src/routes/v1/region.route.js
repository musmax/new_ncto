const express = require('express');
const validate = require('../../middlewares/validate');
const { regionValidation } = require('../../validations');
const { regionController } = require('../../controllers');

const router = express.Router();

router.route('/').get(validate(regionValidation.queryRegions), regionController.fetchAllRegions);

router.route('/:regionId').get(validate(regionValidation.getRegionById), regionController.fetchRegionById);

module.exports = router;

/**
 * @swagger
 * tags:
 *   name: Regions
 *   description: Region management and retrieval
 */

/**
 * @swagger
 * /regions:
 *   get:
 *     summary: Get all regions
 *     description: All users can get list of regions.
 *     tags: [Regions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: title
 *         schema:
 *           type: string
 *         description: Region title
 *       - in: query
 *         name: acronym
 *         schema:
 *           type: string
 *         description: Region acronym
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
 *                   example: Regions fetched successfully
 *                 data:
 *                   $ref: '#/components/schemas/RegionList'
 */

/**
 * @swagger
 * /regions/{id}:
 *   get:
 *     summary: Get a region
 *     description: Get a region by ID.
 *     tags: [Regions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Region id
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
 *                   example: Region fetched successfully
 *                 data:
 *                   $ref: '#/components/schemas/Region'
 *
 */


