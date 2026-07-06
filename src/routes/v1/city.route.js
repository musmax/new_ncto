const express = require('express');
const auth = require('../../middlewares/auth');
const validate = require('../../middlewares/validate');
const { cityValidation } = require('../../validations');
const { cityController } = require('../../controllers');

const router = express.Router();

router
  .route('/')
  .get(validate(cityValidation.fetchAllCities), cityController.fetchAllcitys)
  .post(auth('cities.manage'), validate(cityValidation.createCity), cityController.createcitys);

router
  .route('/:id')
  .get(validate(cityValidation.fetchCityById), cityController.fetchcitysById)
  .patch(auth('cities.manage'), validate(cityValidation.updateCityById), cityController.updatecitysById)
  .delete(auth('cities.manage'), validate(cityValidation.deleteCityById), cityController.deletecitysById);

module.exports = router;

/**
 * @swagger
 * tags:
 *   name: cities
 *   description: cities management
 */

/**
 * @swagger
 * /cities:
 *   get:
 *     summary: Get all cities
 *     description: All users can get list of cities.
 *     tags: [cities]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: countryId
 *         schema:
 *           type: number
 *         description: filter by country id
 *       - in: query
 *         name: name
 *         schema:
 *           type: string
 *         description: filter by name
 *       - in: query
 *         name: stateName
 *         schema:
 *           type: string
 *         description: filter by state name(s) (comma-separated)
 *         example: 'Lagos,Abia'
 *       - in: query
 *         name: page
 *         schema:
 *           type: number
 *         description: page number
 *       - in: query
 *         name: paginate
 *         schema:
 *           type: number
 *         description: records per page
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
 *                   example: cities fetched successfully
 *                 data:
 *                   $ref: '#/components/schemas/Cities'
 */

/**
 * @swagger
 * /cities/{id}:
 *   get:
 *     summary: Get a cities
 *     description: Get a cities by ID.
 *     tags: [cities]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: number
 *         description: cities id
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
 *                   type: number
 *                   example: cities fetched successfully
 *                 data:
 *                   $ref: '#/components/schemas/Cities'
 */
