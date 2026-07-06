const express = require('express');
const auth = require('../../middlewares/auth');
const validate = require('../../middlewares/validate');
const { moduleValidation } = require('../../validations');
const { moduleController } = require('../../controllers');

const router = express.Router();

router
  .route('/')
  .get(validate(moduleValidation.fetchAllModules), moduleController.fetchAllModules)
  .post(
    auth(),
    validate(moduleValidation.createModule),
    moduleController.createModule
  );

router
  .route('/:moduleId')
  .get(validate(moduleValidation.fetchModuleById), moduleController.fetchModuleById)
  .patch(
    auth(),
    validate(moduleValidation.updateModuleById),
    moduleController.updateModuleById
  )
  .delete(
    auth(),
    validate(moduleValidation.deleteModuleById),
    moduleController.deleteModuleById
  );

module.exports = router;

/**
 * @swagger
 * tags:
 *   name: Modules
 *   description: Module management
 */

/**
 * @swagger
 * /modules:
 *   get:
 *     summary: Get all modules
 *     description: All users can get list of modules.
 *     tags: [Modules]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: name
 *         schema:
 *           type: string
 *         description: Module name
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [createdAt, updatedAt, name]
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
 *         description: Maximum number of modules.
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
 *                   example: Modules fetched successfully
 *                 data:
 *                   $ref: '#/components/schemas/ModuleList'
 *   post:
 *     summary: Create a module
 *     description: Only authenticated users can create a module.
 *     tags: [Modules]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Module'
 *     responses:
 *       "201":
 *         description: Created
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
 *                   example: Module created successfully
 *                 data:
 *                   $ref: '#/components/schemas/Module'
 */

/**
 * @swagger
 * /modules/{id}:
 *   get:
 *     summary: Get a module
 *     description: Get a module by ID.
 *     tags: [Modules]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Module id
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
 *                   example: Module fetched successfully
 *                 data:
 *                   $ref: '#/components/schemas/Module'
 *   patch:
 *     summary: Update module
 *     description: Only authenticated users can update a module.
 *     tags: [Modules]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Module id
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Module'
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
 *                   example: Module updated successfully
 *   delete:
 *     summary: Delete module
 *     description: Only authenticated users can delete a module.
 *     tags: [Modules]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Module id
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
 *                   example: Module deleted successfully
 */

