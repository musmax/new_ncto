const express = require('express');
const auth = require('../../middlewares/auth');
const { adminDashboardController } = require('../../controllers');

const router = express.Router();

router.get('/', auth('users.view'), adminDashboardController.getAdminDashboardStats);

module.exports = router;

/**
 * @swagger
 * tags:
 *   name: AdminDashboard
 *   description: Super-Admin dashboard statistics
 */

/**
 * @swagger
 * /admin/dashboard:
 *   get:
 *     summary: Get super-admin dashboard statistics
 *     description: Returns aggregated data for the super-admin dashboard, including interventions, organizations, and beneficiary demographics.
 *     tags: [AdminDashboard]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: zone
 *         schema:
 *           type: string
 *         description: Filter by region/zone
 *       - in: query
 *         name: month
 *         schema:
 *           type: string
 *         description: Filter by month (e.g., JAN, FEB)
 *       - in: query
 *         name: year
 *         schema:
 *           type: integer
 *         description: Filter by year (e.g., 2025)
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
 *                   example: Admin dashboard statistics fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     topCards:
 *                       type: object
 *                       properties:
 *                         totalInterventions:
 *                           type: number
 *                         ongoingInterventions:
 *                           type: number
 *                         totalOrganizations:
 *                           type: number
 *                     demographics:
 *                       type: object
 *                       properties:
 *                         gender:
 *                           type: object
 *                           properties:
 *                             male:
 *                               type: number
 *                             female:
 *                               type: number
 *                             total:
 *                               type: number
 *                             malePercentage:
 *                               type: number
 *                             femalePercentage:
 *                               type: number
 *                         age:
 *                           type: object
 *                           properties:
 *                             "18-24":
 *                               type: number
 *                             "25-34":
 *                               type: number
 *                             "35-44":
 *                               type: number
 *                             "44-54":
 *                               type: number
 *                             "55+":
 *                               type: number
 *                     additionalStats:
 *                       type: object
 *                       properties:
 *                         interventionSponsors:
 *                           type: number
 *                         pendingInterventions:
 *                           type: number
 *                         totalLivelihood:
 *                           type: number
 *                         totalBeneficiaries:
 *                           type: number
 *                     charts:
 *                       type: object
 *                       properties:
 *                         monthlyDisbursement:
 *                           type: array
 *                           items:
 *                             type: object
 *                             properties:
 *                               month:
 *                                 type: string
 *                               amount:
 *                                 type: number
 *                         disbursementByRegion:
 *                           type: array
 *                           items:
 *                             type: object
 *                             properties:
 *                               region:
 *                                 type: string
 *                               amount:
 *                                 type: number
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "403":
 *         $ref: '#/components/responses/Forbidden'
 */
