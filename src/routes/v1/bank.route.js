const express = require('express');
const auth = require('../../middlewares/auth');
const { bankController } = require('../../controllers');

const router = express.Router();

/**
 * @swagger
 * /banks:
 *   get:
 *     summary: Get all banks from local database
 *     tags: [Banks]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: includeInactive
 *         schema:
 *           type: boolean
 *         description: Include inactive banks
 *     responses:
 *       200:
 *         description: Banks fetched successfully
 */
router
  .route('/')
  .get(auth(), bankController.getAllBanks);

/**
 * @swagger
 * /banks/sync:
 *   post:
 *     summary: Sync banks from Remita API
 *     tags: [Banks]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Banks synced successfully
 */
router
  .route('/sync')
  .post(auth(), bankController.syncBanksFromRemita);

/**
 * @swagger
 * /banks/remita:
 *   get:
 *     summary: Get banks directly from Remita API (without saving)
 *     tags: [Banks]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Banks fetched from Remita
 */
router
  .route('/remita')
  .get(auth(), bankController.getBanksFromRemita);

/**
 * @swagger
 * /banks/search:
 *   get:
 *     summary: Search bank by name (fuzzy matching)
 *     tags: [Banks]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: name
 *         required: true
 *         schema:
 *           type: string
 *         description: Bank name to search
 *     responses:
 *       200:
 *         description: Bank found
 *       404:
 *         description: Bank not found
 */
router
  .route('/search')
  .get(auth(), bankController.searchBankByName);

/**
 * @swagger
 * /banks/config-check:
 *   get:
 *     summary: Check Remita configuration (debug endpoint)
 *     tags: [Banks]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Configuration check result
 */
router
  .route('/config-check')
  .get(auth(), bankController.checkRemitaConfig);

/**
 * @swagger
 * /banks/{code}:
 *   get:
 *     summary: Get bank by Remita code
 *     tags: [Banks]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: code
 *         required: true
 *         schema:
 *           type: string
 *         description: Remita bank code
 *     responses:
 *       200:
 *         description: Bank found
 *       404:
 *         description: Bank not found
 */
router
  .route('/:code')
  .get(auth(), bankController.getBankByCode);

module.exports = router;

