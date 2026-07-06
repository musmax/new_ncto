/**
 * Bull worker for POST /payments/initiate-db-pending only.
 * Normal initiate uses paymentProcessing.job.js (`initiate-relief-payments`).
 */
const { paymentInitiationQueue } = require('../config/queue');
const { NewPayment } = require('../models/new_payment.model');
const { Relief } = require('../models/relief.model');
const { ReliefPaymentScheduler } = require('../models/reliefPaymentScheduler.model');
const { PaymentApproval } = require('../models/payment_approval.model');
const { Organisation } = require('../models/organisation.model');
const remitaService = require('../services/remita.service');
const { remita } = require('../config/config');
const bulkPaymentBuilderService = require('../services/bulkPaymentBuilder.service');
const dbPendingPaymentService = require('../services/dbPendingPayment.service');
const { sequelize } = require('../config/database');
const { Op } = require('sequelize');
const logger = require('../config/logger');
const { resolvePaymentChunkSize } = require('../constants/paymentInitiation');

const truncateSchedulerText = (s, maxLen = 16000) => {
  if (s == null) return null;
  const t = String(s);
  return t.length <= maxLen ? t : `${t.slice(0, maxLen)}…`;
};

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
  return { remita: null, system: msg };
};

const processInitiateDbPendingPaymentsJob = async (job) => {
  const d = job.data || {};
  const reliefId = d.reliefId;
  const schedulerId = d.schedulerId;
  const stateName = dbPendingPaymentService.normalizeState(d.state);
  const paymentCycle = Number(d.paymentCycle);
  const chunkSize = resolvePaymentChunkSize(d.chunkSize);

  logger.info(
    `[initiate-db-pending] JOB_START bullJobId=${job.id} reliefId=${reliefId} schedulerId=${schedulerId} state=${stateName} cycle=${paymentCycle}`
  );

  console.log('[initiate-db-pending] job config', {
    bullJobId: job.id,
    definedJobId: job.opts && job.opts.jobId,
    reliefId,
    schedulerId,
    state: stateName,
    paymentCycle,
    chunkSize,
  });

  if (!reliefId || !schedulerId || !stateName || !Number.isFinite(paymentCycle)) {
    throw new Error('reliefId, schedulerId, state, and paymentCycle are required');
  }

  const scheduler = await ReliefPaymentScheduler.findByPk(schedulerId);
  if (!scheduler || scheduler.status !== 'approved') {
    throw new Error(`Scheduler ${schedulerId} not found or not approved`);
  }
  if (Number(scheduler.payment_cycle) !== paymentCycle) {
    throw new Error(
      `paymentCycle mismatch: scheduler has cycle ${scheduler.payment_cycle}, job has ${paymentCycle}`
    );
  }

  const relief = await Relief.findByPk(reliefId);
  if (!relief) throw new Error(`Relief ${reliefId} not found`);

  const paymentAmount = Number(relief.amountPerBenefactor);
  if (!paymentAmount || paymentAmount <= 0) throw new Error('Invalid payment amount');

  const approval = await PaymentApproval.findByPk(scheduler.paymentApprovalId);
  if (!approval) throw new Error(`PaymentApproval ${scheduler.paymentApprovalId} not found`);

  const organisation = await Organisation.findByPk(relief.organizationId);
  if (!organisation) throw new Error('Organisation not found');

  const orgAccount = {
    accountNo: organisation.accountNo || remita.accountNo,
    accountName: organisation.accountName || remita.accountName,
    remitaBankCode: organisation.remitaBankCode || remita.remitaBankCode,
    name: organisation.name,
  };

  const bearerToken = await remitaService.getRemitaBearerToken();
  console.log('[initiate-db-pending] Remita authenticated (bearer ready)', {
    tokenChars: String(bearerToken).length,
  });
  const paymentStateId =
    d.stateId != null && d.stateId !== '' ? Number(d.stateId) : approval.stateId;

  const queryCtx = {
    paymentApprovalId: scheduler.paymentApprovalId,
    schedulerId,
    paymentCycle,
    stateName,
  };

  let totalRequested =
    d.totalPending != null && Number.isFinite(Number(d.totalPending))
      ? Number(d.totalPending)
      : null;

  if (totalRequested == null) {
    totalRequested = await dbPendingPaymentService.withDbRetry(
      'estimatePendingCount',
      () => dbPendingPaymentService.estimatePendingCount(queryCtx),
      { retries: 2, delayMs: 5000 }
    );
  }

  console.log('[initiate-db-pending] pending totals', {
    totalRequested,
    totalPendingFromApi: d.totalPending != null ? Number(d.totalPending) : null,
    state: stateName,
  });

  if (!totalRequested) {
    console.log('[initiate-db-pending] nothing pending, exiting', {
      reliefId,
      schedulerId,
      state: stateName,
      paymentCycle,
    });
    return {
      reliefId,
      schedulerId,
      state: stateName,
      paymentCycle,
      totalRequested: 0,
      totalCreated: 0,
      chunksProcessed: 0,
      status: 'NothingPending',
      message: 'No pending beneficiaries for this state/cycle.',
    };
  }

  await ReliefPaymentScheduler.update(
    {
      totalExpectedRecords: totalRequested,
      remitaFailureReason: null,
      systemFailureReason: null,
    },
    { where: { id: schedulerId } }
  ).catch((e) => logger.warn(`[initiate-db-pending] scheduler patch warn ${e.message}`));

  let cumulativeAcceptedByRemita = Number(scheduler.totalAcceptedByRemita) || 0;
  let totalCreated = 0;
  let chunksProcessed = 0;

  try {
    for await (const beneficiaryIds of dbPendingPaymentService.streamPendingBeneficiaryIdChunks(
      queryCtx,
      chunkSize
    )) {
      chunksProcessed += 1;

      console.log('[initiate-db-pending] chunk fetched ids', {
        chunk: chunksProcessed,
        chunkSize,
        beneficiaryIdCount: beneficiaryIds.length,
        firstId: beneficiaryIds[0],
        lastId: beneficiaryIds[beneficiaryIds.length - 1],
        totalCreatedSoFar: totalCreated,
      });

      const beneficiaries = await dbPendingPaymentService.withDbRetry(
        `loadBeneficiaries chunk=${chunksProcessed}`,
        () => dbPendingPaymentService.loadBeneficiariesByIds(beneficiaryIds)
      );
      if (!beneficiaries.length) continue;

      const { payload, identifierToBeneficiary } =
        await bulkPaymentBuilderService.buildConnectGatewayBulkPayloadFromBeneficiaries(
          beneficiaries,
          orgAccount,
          relief,
          paymentAmount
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
          payment_cycle: paymentCycle,
          stateId: paymentStateId,
          paidPaymentCycle: paymentCycle,
          metadata: {
            remitaInitialBatchRef: preBatchRef,
            dbPending: true,
            state: stateName,
          },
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

      try {
        const insertTx = await sequelize.transaction();
        try {
          await NewPayment.bulkCreate(prePayments, { transaction: insertTx, ignoreDuplicates: true });
          await insertTx.commit();
        } catch (insertErr) {
          await insertTx.rollback();
          throw insertErr;
        }

        await ReliefPaymentScheduler.update({ batchRef: preBatchRef }, { where: { id: schedulerId } });
        await ReliefPaymentScheduler.increment('totalPushedToRemita', {
          by: prePayments.length,
          where: { id: schedulerId },
        });

        logger.info(
          `[initiate-db-pending] chunk=${chunksProcessed} calling Remita rows=${prePayments.length} state=${stateName}`
        );
        console.log('[initiate-db-pending] calling Remita initiateBulkFundTransfer', {
          chunk: chunksProcessed,
          rows: prePayments.length,
          batchRef: preBatchRef,
          state: stateName,
        });

        let remitaResponse;
        try {
          remitaResponse = await remitaService.initiateBulkFundTransfer(payload, { bearerToken });
        } catch (remitaErr) {
          await removeInitiatedRows();
          throw remitaErr;
        }

        const rStatus = String(remitaResponse?.status || remitaResponse?.data?.status || '').trim();
        const rBatchRef =
          remitaResponse?.data?.batchPaymentIdentifier ||
          remitaResponse?.data?.batchRef ||
          remitaResponse?.batchRef ||
          preBatchRef;
        const rAuthId = remitaResponse?.data?.authorizationId || remitaResponse?.authorizationId || null;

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
                  dbPending: true,
                  state: stateName,
                },
              },
              {
                where: { paymentIdentifier: { [Op.in]: paymentIdentifiers } },
                transaction: updateTx,
              }
            );
            await updateTx.commit();
          } catch (updateErr) {
            await updateTx.rollback();
            throw updateErr;
          }

          totalCreated += prePayments.length;
          cumulativeAcceptedByRemita += acceptedCountFromRemitaResponse(
            remitaResponse,
            prePayments.length
          );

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
            `[initiate-db-pending] chunk=${chunksProcessed} SUCCESS rows=${prePayments.length} totalCreated=${totalCreated}`
          );
          console.log('[initiate-db-pending] Remita bulk initiate accepted', {
            chunk: chunksProcessed,
            remitaStatus: rStatus,
            rows: prePayments.length,
            batchRef: rBatchRef,
            totalCreatedSoFar: totalCreated,
            state: stateName,
          });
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
          `[initiate-db-pending] chunk=${chunksProcessed} FAILED msg=${innerError.message}`
        );
        throw innerError;
      }

      const pct =
        totalRequested > 0 ? Math.min(100, Math.round((totalCreated / totalRequested) * 100)) : 0;
      job.progress(pct);
    }
  } catch (loopErr) {
    const { remita, system } = classifyInitiateJobFailure(loopErr);
    const patch = {};
    if (remita) patch.remitaFailureReason = truncateSchedulerText(remita);
    if (system) patch.systemFailureReason = truncateSchedulerText(system);
    if (Object.keys(patch).length) {
      await ReliefPaymentScheduler.update(patch, { where: { id: schedulerId } }).catch(() => {});
    }
    throw loopErr;
  }

  return {
    reliefId,
    schedulerId,
    state: stateName,
    paymentCycle,
    totalRequested,
    totalCreated,
    chunksProcessed,
    status: totalCreated >= totalRequested ? 'Completed' : 'PartialOrSkipped',
  };
};

paymentInitiationQueue.process('initiate-db-pending-payments', 1, processInitiateDbPendingPaymentsJob);

paymentInitiationQueue.on('completed', (job, result) => {
  if (job.name !== 'initiate-db-pending-payments') return;
  logger.info(`[initiate-db-pending] QUEUE_EVENT completed bullJobId=${job.id} result=${JSON.stringify(result)}`);
});

paymentInitiationQueue.on('failed', (job, err) => {
  if (job.name !== 'initiate-db-pending-payments') return;
  logger.error(`[initiate-db-pending] QUEUE_EVENT failed bullJobId=${job?.id} msg=${err?.message}`);
});

module.exports = { processInitiateDbPendingPaymentsJob };
