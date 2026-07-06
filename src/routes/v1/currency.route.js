const express = require('express');
const auth = require('../../middlewares/auth');
const validate = require('../../middlewares/validate');
const {
  createCurrency,
  getAllCurrencies,
  getCurrencyByCode,
  updateCurrencyByCode,
  deleteCurrencyByCode,
} = require('../../controllers/currency.controller');
const {
  createCurrency: createCurrencyValidation,
  updateCurrency,
  getCurrencyByCode: getCurrencyByCodeValidation,
  deleteCurrencyByCode: deleteCurrencyByCodeValidation,
} = require('../../validations/currency.validation');

const router = express.Router();

router
  .route('/')
  .post(auth(), validate(createCurrencyValidation), createCurrency)
  .get(auth(), getAllCurrencies);

router
  .route('/:code')
  .get(auth(), validate(getCurrencyByCodeValidation), getCurrencyByCode)
  .patch(auth(), validate(updateCurrency), updateCurrencyByCode)
  .delete(auth(), validate(deleteCurrencyByCodeValidation), deleteCurrencyByCode);

module.exports = router;

/**
 * @swagger
 * tags:
 *   name: Currencies
 *   description: Currency management
 */

/**
 * @swagger
 * /currencies:
 *   post:
 *     summary: Create a currency
 *     description: Only users with manageCurrencies permission can create a currency.
 *     tags: [Currencies]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - code
 *               - name
 *             properties:
 *               code:
 *                 type: string
 *                 minLength: 3
 *                 maxLength: 3
 *               name:
 *                 type: string
 *               symbol:
 *                 type: string
 *             example:
 *               code: USD
 *               name: United States Dollar
 *               symbol: $
 *     responses:
 *       "201":
 *         description: Created
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Currency'
 *       "400":
 *         $ref: '#/components/responses/DuplicateEmail'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "403":
 *         $ref: '#/components/responses/Forbidden'
 *
 *   get:
 *     summary: Get all currencies
 *     description: Only users with getCurrencies permission can retrieve all currencies.
 *     tags: [Currencies]
 *     security:
 *       - bearerAuth: []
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
 *                 message:
 *                   type: string
 *                 data:
 *                   $ref: '#/components/schemas/CurrencyList'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "403":
 *         $ref: '#/components/responses/Forbidden'
 */

/**
 * @swagger
 * /currencies/{code}:
 *   get:
 *     summary: Get a currency
 *     description: Only users with getCurrencies permission can retrieve a currency.
 *     tags: [Currencies]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: code
 *         required: true
 *         schema:
 *           type: string
 *         description: Currency code
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Currency'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "403":
 *         $ref: '#/components/responses/Forbidden'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 *
 *   patch:
 *     summary: Update a currency
 *     description: Only users with manageCurrencies permission can update a currency.
 *     tags: [Currencies]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: code
 *         required: true
 *         schema:
 *           type: string
 *         description: Currency code
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *               symbol:
 *                 type: string
 *             example:
 *               name: US Dollar
 *               symbol: US$
 *     responses:
 *       "200":
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Currency'
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "403":
 *         $ref: '#/components/responses/Forbidden'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 *
 *   delete:
 *     summary: Delete a currency
 *     description: Only users with manageCurrencies permission can delete a currency.
 *     tags: [Currencies]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: code
 *         required: true
 *         schema:
 *           type: string
 *         description: Currency code
 *     responses:
 *       "204":
 *         description: No Content
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "403":
 *         $ref: '#/components/responses/Forbidden'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 */
