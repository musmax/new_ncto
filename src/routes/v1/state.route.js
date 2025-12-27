const express = require('express');
const auth = require('../../middlewares/auth');
const validate = require('../../middlewares/validate');
const { stateValidation } = require('../../validations');
const { stateController } = require('../../controllers');

const router = express.Router();

router
  .route('/')
  .get(validate(stateValidation.fetchAllStates), stateController.fetchAllstates)
  .post(auth('states.manage'), validate(stateValidation.createState), stateController.createstates);

router
  .route('/:id')
  .get(validate(stateValidation.fetchStateById), stateController.fetchstatesById)
  .patch(auth('states.manage'), validate(stateValidation.updateStateById), stateController.updatestatesById)
  .delete(auth('states.manage'), validate(stateValidation.deleteStateById), stateController.deletestatesById);

module.exports = router;

/**
 * @swagger
 * tags:
 *   name: state
 *   description: state management
 */

/**
 * @swagger
 * /states:
 *   get:
 *     summary: Get all state
 *     description: All users can get list of state.
 *     tags: [state]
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
 *         name: region
 *         schema:
 *           type: string
 *         description: filter by region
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
 *                   example: state fetched successfully
 *                 data:
 *                   $ref: '#/components/schemas/State'
 */

/**
 * @swagger
 * /states/{id}:
 *   get:
 *     summary: Get a state
 *     description: Get a state by ID.
 *     tags: [state]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: number
 *         description: state id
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
 *                   example: state fetched successfully
 *                 data:
 *                   $ref: '#/components/schemas/State'
 */
