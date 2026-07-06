const express = require('express');
const auth = require('../../middlewares/auth');
const validate = require('../../middlewares/validate');
const { beneficiaryValidation } = require('../../validations');
const { beneficiaryController } = require('../../controllers');

const router = express.Router();

router
  .route('/')
  .get(auth(), validate(beneficiaryValidation.fetchAllBeneficiaries), beneficiaryController.fetchAllBeneficiaries)
  .post(auth(), validate(beneficiaryValidation.createBeneficiary), beneficiaryController.createBeneficiary);

router
  .route('/verify')
  .post(auth(), validate(beneficiaryValidation.verifyBeneficiaries), beneficiaryController.verifyBeneficiaries);
// .post(auth('beneficiary.manage'), validate(beneficiaryValidation.createBeneficiary), beneficiaryController.createBeneficiary);

router
  .route('/:beneficiaryId')
  .get(auth(), validate(beneficiaryValidation.fetchBeneficiaryById), beneficiaryController.fetchBeneficiaryById);

module.exports = router;

/**
 * @swagger
 * tags:
 *   name: Beneficiaries
 *   description: Beneficiary management
 */

/**
 * @swagger
 * /beneficiaries:
 *   get:
 *     summary: Get all beneficiaries
 *     description: All users can get list of beneficiaries.
 *     tags: [Beneficiaries]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: firstName
 *         schema:
 *           type: string
 *         description: Beneficiary first name
 *       - in: query
 *         name: gender
 *         schema:
 *           type: string
 *         description: Beneficiary gender
 *       - in: query
 *         name: hasBeenVerified
 *         schema:
 *           type: boolean
 *         description: Beneficiary verification status
 *       - in: query
 *         name: stateOfOrigin
 *         schema:
 *           type: string
 *         description: Beneficiary stateOfOrigin
 *       - in: query
 *         name: stateOfResidence
 *         schema:
 *           type: string
 *         description: Beneficiary stateOfResidence
 *       - in: query
 *         name: lastName
 *         schema:
 *           type: string
 *         description: Beneficiary last name
 *       - in: query
 *         name: nin
 *         schema:
 *           type: string
 *         description: Beneficiary NIN
 *       - in: query
 *         name: bvn
 *         schema:
 *           type: string
 *         description: Beneficiary BVN
 *       - in: query
 *         name: hasBeenVerified
 *         schema:
 *           type: boolean
 *         description: Filter by verification status
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [createdAt, updatedAt, firstName, lastName]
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
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         description: Page number (default 1). Omitting page/paginate still returns one page only.
 *       - in: query
 *         name: paginate
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 25
 *         description: Page size (default 25, max 100). Required for safe listing — never returns all rows.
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
 *                   example: Beneficiaries fetched successfully
 *                 data:
 *                   $ref: '#/components/schemas/BeneficiaryList'
 *   post:
 *     summary: Create a beneficiary
 *     description: Only admins can create a beneficiary.
 *     tags: [Beneficiaries]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Beneficiary'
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
 *                   example: Beneficiary created successfully
 *                 data:
 *                   $ref: '#/components/schemas/Beneficiary'
 */

/**
 * @swagger
 * /beneficiaries/verify:
 *   post:
 *     summary: Verify beneficiaries
 *     description: Mark one or more beneficiaries as verified.
 *     tags: [Beneficiaries]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - beneficiaryIds
 *             properties:
 *               beneficiaryIds:
 *                 oneOf:
 *                   - type: integer
 *                   - type: array
 *                     items:
 *                       type: integer
 *                 description: A single beneficiary ID or an array of IDs.
 *                 example: [1, 2, 3]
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
 *                   example: Beneficiaries verified successfully
 */

/**
 * @swagger
 * /beneficiaries/{id}:
 *   get:
 *     summary: Get a beneficiary
 *     description: Get a beneficiary by ID.
 *     tags: [Beneficiaries]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Beneficiary id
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
 *                   example: Beneficiary fetched successfully
 *                 data:
 *                   $ref: '#/components/schemas/Beneficiary'
 *
 */


