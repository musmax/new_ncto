const express = require('express');
const auth = require('../../middlewares/auth');
const validate = require('../../middlewares/validate');
const { reliefValidation } = require('../../validations');
const { reliefController } = require('../../controllers');

const router = express.Router();

router
  .route('/')
  .get(validate(reliefValidation.fetchAllReliefs), reliefController.fetchAllReliefs)
  .post(auth(), validate(reliefValidation.createRelief), reliefController.createRelief);
  // .post(auth('relief.manage'), validate(reliefValidation.createRelief), reliefController.createRelief);

router
  .route('/:reliefId')
  .get(validate(reliefValidation.fetchReliefById), reliefController.fetchReliefById)
  .patch(auth(), validate(reliefValidation.updateReliefById), reliefController.updateReliefById)
  .delete(auth(), validate(reliefValidation.deleteReliefById), reliefController.deleteReliefById);

module.exports = router;

/**
 * @swagger
 * tags:
 *   name: Relief
 *   description: Relief management
 */

/**
 * @swagger
 * /reliefs:
 *   get:
 *     summary: Get all reliefs
 *     description: All users can get list of reliefs.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: title
 *         schema:
 *           type: string
 *         description: Relief title
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [pending, under-review, approved]
 *         description: Relief status
 *       - in: query
 *         name: paymentMethod
 *         schema:
 *           type: string
 *           enum: [cash, kind]
 *         description: Relief payment method
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [createdAt, updatedAt, title, status]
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
 *         description: Maximum number of reliefs.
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
 *                   example: Reliefs fetched successfully
 *                 data:
 *                   $ref: '#/components/schemas/ReliefList'
 *   post:
 *     summary: Create a relief
 *     description: Only admins can create a relief.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Relief'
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
 *                   example: Relief created successfully
 *                 data:
 *                   $ref: '#/components/schemas/Relief'
 */

/**
 * @swagger
 * /reliefs/{reliefId}:
 *   get:
 *     summary: Get a relief
 *     description: Get a relief by ID.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Relief id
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
 *                   example: Relief fetched successfully
 *                 data:
 *                   $ref: '#/components/schemas/Relief'
 *   patch:
 *     summary: Update a relief
 *     description: Only admins can update a relief. All fields are optional.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Relief id
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ReliefUpdateBody'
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
 *                   example: Relief updated successfully
 *                 data:
 *                   $ref: '#/components/schemas/Relief'
 *   delete:
 *     summary: Delete a relief
 *     description: Only admins can delete a relief.
 *     tags: [Relief]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reliefId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Relief id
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
 *                   example: Relief deleted successfully
 */


