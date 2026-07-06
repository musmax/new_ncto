const express = require('express');
const auth = require('../../middlewares/auth');
const validate = require('../../middlewares/validate');
const { organisationValidation } = require('../../validations');
const { organisationController } = require('../../controllers');

const router = express.Router();

router
  .route('/')
  .get(
    auth(),
    validate(organisationValidation.fetchAllOrganisations),
    organisationController.fetchAllOrganisations
  )
  .post(
    auth('users.manage'),
    validate(organisationValidation.createOrganisation),
    organisationController.createOrganisation
  );

router
  .route('/:organisationId')
  .get(
    auth(),
    validate(organisationValidation.fetchOrganisationById),
    organisationController.fetchOrganisationById
  )
  .patch(
    auth('users.manage'),
    validate(organisationValidation.updateOrganisationById),
    organisationController.updateOrganisationById
  )
  .delete(
    auth('users.manage'),
    validate(organisationValidation.deleteOrganisationById),
    organisationController.deleteOrganisationById
  );

router
  .route('/:organisationId/users')
  .post(
    auth('organisations.manage'),
    validate(organisationValidation.addUserToOrganisation),
    organisationController.addUserToOrganisation
  );
// .delete(
//   auth('organisations.manage'),
//   validate(organisationValidation.removeUserFromOrganisation),
//   organisationController.removeUserFromOrganisation
// );

router
  .route('/:organisationId/users/role')
  .patch(
    auth('users.manage'),
    validate(organisationValidation.changeUserRole),
    organisationController.changeUserRole
  );

module.exports = router;

/**
 * @swagger
 * tags:
 *   name: Organisations
 *   description: Organisation management
 */

/**
 * @swagger
 * /organisations:
 *   get:
 *     summary: Get all organisations
 *     description: Users with 'organisations.get' permission can get list of organisations.
 *     tags: [Organisations]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: name
 *         schema:
 *           type: string
 *         description: Organisation name
 *       - in: query
 *         name: industry
 *         schema:
 *           type: string
 *         description: Organisation industry
 *       - in: query
 *         name: size
 *         schema:
 *           type: string
 *           enum: [small, medium, large, enterprise]
 *         description: Organisation size
 *       - in: query
 *         name: isActive
 *         schema:
 *           type: boolean
 *         description: Organisation active status
 *       - in: query
 *         name: hasPendingReliefAwaitingNctoApproval
 *         schema:
 *           type: boolean
 *         description: Filter organisations by pending relief awaiting NCTO approval flag
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [createdAt, updatedAt, name, industry, size]
 *         description: default to createdAt
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *         default: desc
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
 *         description: Maximum number of organisations.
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
 *                   example: Organisations fetched successfully
 *                 data:
 *                   $ref: '#/components/schemas/OrganisationList'
 */

/**
 * @swagger
 * /organisations/{organisationId}:
 *   get:
 *     summary: Get an organisation
 *     description: Users with 'organisations.get' permission can get an organisation by ID with departments and users.
 *     tags: [Organisations]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: organisationId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Organisation id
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
 *                   example: Organisation fetched successfully
 *                 data:
 *                   $ref: '#/components/schemas/OrganisationWithDetails'
 *   patch:
 *     summary: Update organisation
 *     description: Users with 'organisations.manage' permission can update an organisation.
 *     tags: [Organisations]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: organisationId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Organisation id
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/OrganisationUpdateBody'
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
 *                   example: Organisation updated successfully
 *                 data:
 *                   $ref: '#/components/schemas/Organisation'
 *   delete:
 *     summary: Delete organisation
 *     description: Users with 'organisations.manage' permission can delete an organisation.
 *     tags: [Organisations]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: organisationId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Organisation id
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
 *                   example: Organisation deleted successfully
 */

/**
 * @swagger
 * /organisations/{organisationId}/users:
 *   post:
 *     summary: Add users to organisation
 *     description: Users with 'organisations.manage' permission can add one or more users to an organisation.
 *     tags: [Organisations]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: organisationId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Organisation id
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: array
 *             items:
 *               type: object
 *               required:
 *                 - firstName
 *                 - lastName
 *                 - email
 *                 - username
 *                 - password
 *                 - role
 *               properties:
 *                 firstName:
 *                   type: string
 *                   example: John
 *                 lastName:
 *                   type: string
 *                   example: Doe
 *                 email:
 *                   type: string
 *                   format: email
 *                   example: john.doe@example.com
 *                 username:
 *                   type: string
 *                   example: johndoe
 *                 password:
 *                   type: string
 *                   format: password
 *                   example: password123
 *                 role:
 *                   type: integer
 *                   example: 2
 *           example:
 *             - firstName: John
 *               lastName: Doe
 *               email: john.doe@example.com
 *               username: johndoe
 *               password: password123
 *               role: 2
 *             - firstName: Jane
 *               lastName: Smith
 *               email: jane.smith@example.com
 *               username: janesmith
 *               password: password123
 *               role: 3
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
 *                   example: Users added to organisation successfully
 *                 data:
 *                   $ref: '#/components/schemas/Organisation'
 *       "400":
 *         $ref: '#/components/responses/BadRequest'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 */

/**
 * @swagger
 * /organisations/{organisationId}/users/role:
 *   patch:
 *     summary: Change user role in organisation
 *     description: Users with 'organisations.manage' permission can change a user's role within an organisation.
 *     tags: [Organisations]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: organisationId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Organisation id
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - userId
 *               - roleId
 *             properties:
 *               userId:
 *                 type: integer
 *                 example: 1
 *               roleId:
 *                 type: integer
 *                 example: 2
 *           example:
 *             userId: 1
 *             roleId: 2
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
 *                   example: User role changed successfully
 *                 data:
 *                   $ref: '#/components/schemas/User'
 *       "400":
 *         $ref: '#/components/responses/BadRequest'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 */
