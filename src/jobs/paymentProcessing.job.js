const { paymentProcessingQueue, paymentInitiationQueue } = require('../config/queue');
const { Payment } = require('../models/payment.model');
const { Beneficiary } = require('../models/beneficiary.model');
const { NewPayment } = require('../models/new_payment.model');
const { Relief } = require('../models/relief.model');
const { ReliefPaymentScheduler } = require('../models/reliefPaymentScheduler.model');
const { PaymentApproval } = require('../models/payment_approval.model');
const { Organisation } = require('../models/organisation.model');
const { RealReliefRequestPayment } = require('../models/realReliefRequestPayment.model');
const { RealBeneficiary } = require('../models/real_beneficiary.model');
const remitaService = require('../services/remita.service');
const { remita } = require('../config/config');
const bulkPaymentBuilderService = require('../services/bulkPaymentBuilder.service');
const paymentGatewayService = require('../services/paymentGateway.service');
const { sequelize } = require('../config/database');

const { Transaction, Op } = require('sequelize');
const logger = require('../config/logger');
const ApiError = require('../utils/ApiError');
const { resolvePaymentChunkSize } = require('../constants/paymentInitiation');

const truncateSchedulerText = (s, maxLen = 16000) => {
  if (s == null) return null;
  const t = String(s);
  return t.length <= maxLen ? t : `${t.slice(0, maxLen)}…`;
};

/** If Remita returns an explicit accepted count, use it; else assume full chunk accepted. */
const acceptedCountFromRemitaResponse = (remitaResponse, fallbackLen) => {
  const d = remitaResponse?.data;
  if (!d || typeof d !== 'object') return fallbackLen;
  const keys = [
    'successfulTransactions',
    'acceptedTransactions',
    'successCount',
    'successfulCount',
    'transactionCount',
    'processedCount',
    'noOfSuccessfulTransactions',
  ];
  for (const k of keys) {
    const v = d[k];
    const n = typeof v === 'number' ? v : parseInt(v, 10);
    if (Number.isFinite(n) && n >= 0) return n;
  }
  return fallbackLen;
};

const classifyInitiateJobFailure = (err) => {
  const msg = err && err.message ? String(err.message) : String(err);
  if (/^Remita Error\s*\(/i.test(msg) || /^Remita Error:/i.test(msg)) {
    return { remita: msg, system: null };
  }
  if (err instanceof ApiError) {
    if (/bulk fund transfer|remita|initiating bulk payment|uaa|token|connect-gateway/i.test(msg)) {
      return { remita: msg, system: null };
    }
    return { remita: null, system: msg };
  }
  return { remita: null, system: msg || 'Unknown error' };
};

// /**
//  * Process a single legacy payment row (`payments` table) — used by `retryFailedPayments` / `process-payment` queue.
//  */
const processPaymentJob = async (job) => {
  const { paymentId, reliefId, beneficiaryId } = job.data;

  let payment;
  let transaction;

  try {
    transaction = await sequelize.transaction({
      isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED,
    });

    payment = await Payment.findByPk(paymentId, {
      lock: transaction.LOCK.UPDATE,
      transaction,
      include: [
        {
          model: Beneficiary,
          as: 'beneficiary',
          attributes: ['id', 'accountNo', 'bankName', 'accountName', 'accountBalance'],
        },
      ],
    });

    if (!payment) {
      await transaction.rollback();
      throw new Error(`Payment ${paymentId} not found`);
    }

    if (payment.status !== 'pending') {
      await transaction.rollback();
      logger.info(`Payment ${paymentId} already processed with status: ${payment.status}`);
      return payment;
    }

    await payment.update({ status: 'processing' }, { transaction });
    await transaction.commit();
    transaction = null;

    logger.info(`Processing payment ${paymentId} for beneficiary ${beneficiaryId}`);

    const gatewayResult = await paymentGatewayService.processPayment({
      beneficiaryId: payment.beneficiaryId,
      amount: parseFloat(payment.amount),
      accountNo: payment.beneficiary.accountNo,
      bankName: payment.beneficiary.bankName,
      accountName: payment.beneficiary.accountName,
      currency: payment.currency,
    });

    transaction = await sequelize.transaction();

    if (gatewayResult.success) {
      await payment.update(
        {
          status: 'success',
          reference: gatewayResult.transactionReference,
          processedAt: new Date(),
          metadata: gatewayResult.metadata,
        },
        { transaction }
      );

      await Beneficiary.increment(
        'accountBalance',
        { by: parseFloat(payment.amount), where: { id: payment.beneficiaryId } },
        { transaction }
      );

      logger.info(
        `Payment ${paymentId} successful. Reference: ${gatewayResult.transactionReference}. Beneficiary ${beneficiaryId} credited ${payment.amount}`
      );
    } else {
      await payment.update(
        {
          status: 'failed',
          failureReason: gatewayResult.error || gatewayResult.message,
          retryCount: payment.retryCount + 1,
          processedAt: new Date(),
          metadata: gatewayResult.metadata,
        },
        { transaction }
      );

      logger.warn(`Payment ${paymentId} failed: ${gatewayResult.error || gatewayResult.message}`);
    }

    await transaction.commit();
    return payment;
  } catch (error) {
    if (transaction) {
      await transaction.rollback();
    }

    logger.error(`Error processing payment ${paymentId}:`, error);

    try {
      await Payment.update(
        {
          status: 'failed',
          failureReason: error.message,
          retryCount: sequelize.literal('retryCount + 1'),
          processedAt: new Date(),
        },
        { where: { id: paymentId } }
      );
    } catch (updateError) {
      logger.error(`Error updating payment ${paymentId} status:`, updateError);
    }

    throw error;
  }
};

paymentProcessingQueue.process('process-payment', 10, processPaymentJob);

paymentProcessingQueue.on('completed', (job, result) => {
  const paymentId = result && Object.prototype.hasOwnProperty.call(result, 'id') ? result.id : undefined;
  const status = result && Object.prototype.hasOwnProperty.call(result, 'status') ? result.status : undefined;
  const summary = paymentId != null ? `Payment ID: ${paymentId}, Status: ${status}` : `Result: ${JSON.stringify(result)}`;
  logger.info(`Queue job ${job.id} (${job.name}) completed. ${summary}`);
});

paymentProcessingQueue.on('failed', (job, err) => {
  logger.error(`Payment job ${job.id} failed:`, err.message);
});

paymentProcessingQueue.on('progress', (job, progress) => {
  logger.info(`Payment job ${job.id} progress: ${progress}%`);
});


// Register bulk initiation processor on dedicated queue
/**
 * FULLY CORRECTED: Bulk Initiation Processor
 * Optimizations: 
 * 1. Atomic Transactions (Rollback DB if Remita fails)
 * 2. Deterministic ID Pagination (Avoids slow offsets)
 * 3. Robust Status Normalization
 */
const processInitiateReliefPaymentsJob = async (job) => {
  const jobMeta = {
    bullJobId: job.id,
    definedJobId: job.opts?.jobId,
    reliefId: job.data?.reliefId,
    schedulerId: job.data?.schedulerId,
    userId: job.data?.userId,
  };
  
  logger.info(`[initiate-relief-payments] JOB_START ${JSON.stringify(jobMeta)}`);

  // Hoist for outer catch — `const` inside `try` is not visible in `catch` (TDZ / block scope).
  let reliefId;
  let schedulerId;
  let userId;
  let chunkSize = resolvePaymentChunkSize();

  try {
    const d = job.data || {};
    reliefId = d.reliefId;
    schedulerId = d.schedulerId;
    userId = d.userId;
    chunkSize = resolvePaymentChunkSize(d.chunkSize);

    if (!reliefId || !schedulerId) throw new Error('reliefId and schedulerId are required'); // check if these are required 

    console.log('[initiate-relief-payments] job config', {
      reliefId,
      schedulerId,
      chunkSize,
      bullJobId: job.id,
      definedJobId: job.opts && job.opts.jobId, // check if this is required
    });

    // 1. Initial Data Fetching
    const scheduler = await ReliefPaymentScheduler.findByPk(schedulerId);
    if (!scheduler || scheduler.status !== 'approved') {
      throw new Error(`Scheduler ${schedulerId} not found or not approved`);
    }

    const relief = await Relief.findByPk(reliefId);
    if (!relief) throw new Error(`Relief ${reliefId} not found`);

    const paymentAmount = Number(relief.amountPerBenefactor);
    if (!paymentAmount || paymentAmount <= 0) throw new Error('Invalid payment amount');

    const approval = await PaymentApproval.findByPk(scheduler.paymentApprovalId);
    if (!approval) {
      throw new Error(`PaymentApproval ${scheduler.paymentApprovalId} not found`);
    }

    const organisation = await Organisation.findByPk(relief.organizationId);
    if (!organisation) throw new Error('Organisation not found');

    // Account Fallbacks
    const orgAccount = {
      accountNo: organisation.accountNo || remita.accountNo,
      accountName: organisation.accountName || remita.accountName,
      remitaBankCode: organisation.remitaBankCode || remita.remitaBankCode,
      name: organisation.name
    };

    const bearerToken = await remitaService.getRemitaBearerToken();

    console.log('[initiate-relief-payments] Remita authenticated (bearer ready)', {
      tokenChars: String(bearerToken).length,
    });

    // 2. Beneficiary list from real_relief_request_payments only (legacy relief_request_payments not used)
    const totalRequested = await RealReliefRequestPayment.count({
      where: { paymentApprovalId: scheduler.paymentApprovalId },
    });

    const JoinModel = RealReliefRequestPayment;
    const joinIdField = 'realBeneficiaryId';

    logger.info(`[initiate-relief-payments] Starting loop for ${totalRequested} records.`);

    if (!totalRequested) {
      logger.warn(
        `[initiate-relief-payments] JOB_EARLY_EXIT paymentApprovalId=${scheduler.paymentApprovalId} — no rows in real_relief_request_payments; Remita not called.`
      );
      await ReliefPaymentScheduler.update(
        { hasPaymentInitialised: false },   // processs to revert initiate
        { where: { id: schedulerId } }
      );
      return {
        reliefId,
        schedulerId,
        totalRequested: 0,
        totalCreated: 0,
        chunksProcessed: 0,
        status: 'NoBeneficiaries',
        message:
          'No beneficiaries on this approval in real_relief_request_payments. Populate real rows or use legacy flow; nothing sent to Remita.',
      };
    }

    // console.log('totalRequested:', totalRequested);

    await ReliefPaymentScheduler.update(
      {
        totalExpectedRecords: totalRequested,
        totalPushedToRemita: 0,
        totalAcceptedByRemita: 0,
        remitaFailureReason: null,
        systemFailureReason: null,
      },
      { where: { id: schedulerId } }
    );
    let cumulativeAcceptedByRemita = 0;

    let lastId = 0;
    let totalCreated = 0;
    let chunksProcessed = 0;

    // 3. Main Chunking Loop
    while (true) {
      const joinRows = await JoinModel.findAll({
        where: {
          paymentApprovalId: scheduler.paymentApprovalId,
          [joinIdField]: { [Op.gt]: lastId },
        },
        attributes: [joinIdField],
        order: [[joinIdField, 'ASC']],
        limit: chunkSize,
        raw: true,
      });

      if (!joinRows.length) break;

      chunksProcessed++;
      const beneficiaryIds = joinRows.map(r => r[joinIdField]);
      lastId = beneficiaryIds[beneficiaryIds.length - 1];

      // IDEMPOTENCY: Filter out IDs already processed
      const alreadyCreated = await NewPayment.findAll({
        where: {
          schedulerId,
          payment_cycle: scheduler.payment_cycle,
          realBeneficiaryId: beneficiaryIds,
        },
        attributes: ['realBeneficiaryId'],
        raw: true
      });

      const existingSet = new Set(alreadyCreated.map((r) => r.realBeneficiaryId));
      const pendingIds = beneficiaryIds.filter(id => !existingSet.has(id));

      if (pendingIds.length > 0) {
        console.log('[initiate-relief-payments] chunk progress', {
          chunk: chunksProcessed,
          chunkSize,
          scannedJoinRows: beneficiaryIds.length,
          pendingToPayThisChunk: pendingIds.length,
          lastBeneficiaryId: lastId,
          totalCreatedSoFar: totalCreated,
        });
      }

      if (pendingIds.length === 0) {
        const pct =
          totalRequested > 0 ? Math.round(((chunksProcessed * chunkSize) / totalRequested) * 100) : 0;
        job.progress(Math.min(100, pct));
        continue;
      }

      // 4. Build Payload for Chunk
      const beneficiaries = await RealBeneficiary.findAll({ where: { id: pendingIds } });

      const { payload, identifierToBeneficiary } = 
        await bulkPaymentBuilderService.buildConnectGatewayBulkPayloadFromBeneficiaries(
          beneficiaries, orgAccount, relief, paymentAmount
        );

      const preBatchRef = payload.batchPaymentIdentifier;
      const paymentIdentifiers = Array.from(identifierToBeneficiary.keys());
      const prePayments = [];

      for (const [paymentIdentifier, mapping] of identifierToBeneficiary.entries()) {
        prePayments.push({
          reliefId,
          schedulerId,
          beneficiaryId: null,
          realBeneficiaryId: mapping.beneficiaryId,
          amount: mapping.amount,
          currency: relief.currency || 'NGN',
          status: 'initiated',
          paymentIdentifier,
          batchRef: preBatchRef,
          payment_cycle: scheduler.payment_cycle,
          stateId: approval.stateId,
          paidPaymentCycle: scheduler.payment_cycle,
          metadata: { remitaInitialBatchRef: preBatchRef },
        });
      }

      const removeInitiatedRows = async () => {
        if (!paymentIdentifiers.length) return;
        await NewPayment.destroy({
          where: {
            paymentIdentifier: { [Op.in]: paymentIdentifiers },
            status: 'initiated',
          },
        });
      };

      // Insert → commit → Remita → update status (same pattern as initiate-db-pending).
      // Avoids holding one transaction open across Remita and prevents double-rollback masking real errors.
      try {
        const insertTx = await sequelize.transaction();
        try {
          await NewPayment.bulkCreate(prePayments, { transaction: insertTx, ignoreDuplicates: true });
          await insertTx.commit();
        } catch (insertErr) {
          if (!insertTx.finished) await insertTx.rollback();
          throw insertErr;
        }

        const cumulativePushed = totalCreated + prePayments.length;
        await ReliefPaymentScheduler.update(
          {
            batchRef: preBatchRef,
            totalPushedToRemita: cumulativePushed,
          },
          { where: { id: schedulerId } }
        );

        console.log('[initiate-relief-payments] calling Remita initiateBulkFundTransfer', {
          chunk: chunksProcessed,
          rows: prePayments.length,
          batchRef: preBatchRef,
        });

        let remitaResponse;
        try {
          remitaResponse = await remitaService.initiateBulkFundTransfer(payload, { bearerToken });
        } catch (remitaErr) {
          await removeInitiatedRows();
          throw remitaErr;
        }

        console.log('remitaResponse:', remitaResponse);
        try {
          logger.info(
            `[initiate-relief-payments] Remita response chunk=${chunksProcessed} raw=${JSON.stringify(remitaResponse)}`
          );
        } catch (_) {
          logger.info(`[initiate-relief-payments] Remita response chunk=${chunksProcessed} (stringify skipped)`);
        }

        const rStatus = String(remitaResponse?.status || remitaResponse?.data?.status || '').trim();
        const rBatchRef =
          remitaResponse?.data?.batchPaymentIdentifier ||
          remitaResponse?.data?.batchRef ||
          remitaResponse?.batchRef ||
          preBatchRef;
        const rAuthId =
          remitaResponse?.data?.authorizationId || remitaResponse?.authorizationId || null;

        if (rStatus === '00' || rStatus === '0') {
          const updateTx = await sequelize.transaction();
          try {
            await NewPayment.update(
              {
                status: 'processing',
                authorizationId: rAuthId,
                metadata: {
                  remitaInitialBatchRef: preBatchRef,
                  remitaAuthorizationId: rAuthId,
                  remitaReturnedBatchPaymentIdentifier: rBatchRef,
                },
              },
              {
                where: {
                  paymentIdentifier: { [Op.in]: paymentIdentifiers },
                },
                transaction: updateTx,
              }
            );
            await updateTx.commit();
          } catch (updateErr) {
            if (!updateTx.finished) await updateTx.rollback();
            throw updateErr;
          }

          totalCreated += prePayments.length;

          const acceptedThisChunk = acceptedCountFromRemitaResponse(remitaResponse, prePayments.length);
          cumulativeAcceptedByRemita += acceptedThisChunk;
          if (acceptedThisChunk !== prePayments.length) {
            logger.warn(
              `[initiate-relief-payments] chunk=${chunksProcessed} Remita reported accepted=${acceptedThisChunk} payloadRows=${prePayments.length}`
            );
          }

          await ReliefPaymentScheduler.update(
            {
              authorizationId: rAuthId,
              totalAcceptedByRemita: cumulativeAcceptedByRemita,
              remitaFailureReason: null,
              systemFailureReason: null,
            },
            { where: { id: schedulerId } }
          );

          logger.info(
            `[initiate-relief-payments] Chunk ${chunksProcessed} SUCCESS. ${prePayments.length} records processed. Total: ${totalCreated}`
          );
        } else {
          const msg = remitaResponse?.message || remitaResponse?.data?.message || 'Remita rejected initiation';
          const full = `Remita Error (${rStatus}): ${msg}`;
          await removeInitiatedRows();
          await ReliefPaymentScheduler.update(
            { remitaFailureReason: truncateSchedulerText(full) },
            { where: { id: schedulerId } }
          );
          throw new Error(full);
        }
      } catch (innerError) {
        await removeInitiatedRows().catch(() => {});
        logger.error(
          `[initiate-relief-payments] Chunk ${chunksProcessed} FAILED msg=${innerError.message}`
        );
        throw innerError;
      }

      const pct = totalRequested > 0 ? Math.min(100, Math.round((totalCreated / totalRequested) * 100)) : 0;
      job.progress(pct);
    }

    const paidCount = await NewPayment.count({
      where: { reliefId, schedulerId, payment_cycle: scheduler.payment_cycle },
    });
    const fullyInitiated = paidCount >= totalRequested;
    await ReliefPaymentScheduler.update(
      { hasPaymentInitialised: fullyInitiated },
      { where: { id: schedulerId } }
    );
    if (!fullyInitiated) {
      logger.warn(
        `[initiate-relief-payments] partial coverage schedulerId=${schedulerId} new_payments=${paidCount} expected=${totalRequested} — POST initiate again to resume`
      );
    }

    return {
      totalCreated,
      chunksProcessed,
      totalRequested,
      paidCount,
      status: fullyInitiated ? 'Completed' : 'PartialOrSkipped',
    };

  } catch (error) {
    logger.error(`[initiate-relief-payments] JOB_FATAL: ${error.message}`);
    console.log('error fatal:', error);
    if (schedulerId) {
      const { remita, system } = classifyInitiateJobFailure(error);
      const patch = {};
      if (remita) patch.remitaFailureReason = truncateSchedulerText(remita);
      if (system) patch.systemFailureReason = truncateSchedulerText(system);
      if (Object.keys(patch).length) {
        await ReliefPaymentScheduler.update(patch, { where: { id: schedulerId } }).catch((e) => {
          logger.error(`[initiate-relief-payments] scheduler failure patch failed schedulerId=${schedulerId}`, e.message);
        });
      }
    }
    throw error;
  }
};

// 1 Concurrent worker to ensure database stability during massive bulk operations
paymentInitiationQueue.process('initiate-relief-payments', 1, processInitiateReliefPaymentsJob);

paymentInitiationQueue.on('completed', (job, result) => {
  logger.info(
    `[initiate-relief-payments] QUEUE_EVENT completed bullJobId=${job.id} definedJobId=${job.opts &&
      job.opts.jobId} result=${JSON.stringify(result)}`
  );
});

paymentInitiationQueue.on('failed', async (job, err) => {
  logger.error(
    `[initiate-relief-payments] QUEUE_EVENT failed bullJobId=${job && job.id} definedJobId=${job &&
      job.opts &&
      job.opts.jobId} attemptsMade=${job && job.attemptsMade} message=${err && err.message}`,
    err
  );
  const sid = job && job.data && job.data.schedulerId;
  if (job && job.name === 'initiate-relief-payments' && sid) {
    try {
      const sch = await ReliefPaymentScheduler.findByPk(sid);
      if (sch) {
        sch.hasPaymentInitialised = false;
        await sch.save();
        logger.warn(
          `[initiate-relief-payments] scheduler hasPaymentInitialised=false after final job failure schedulerId=${sid}`
        );
      }
    } catch (e) {
      logger.error(
        `[initiate-relief-payments] could not reset hasPaymentInitialised schedulerId=${sid} message=${e.message}`
      );
    }
  }
});

paymentInitiationQueue.on('stalled', (job) => {
  logger.error(
    `[initiate-relief-payments] QUEUE_EVENT stalled bullJobId=${job.id} definedJobId=${job.opts && job.opts.jobId}`
  );
});



module.exports = {
  paymentProcessingQueue,
  processPaymentJob,
  processInitiateReliefPaymentsJob,
};