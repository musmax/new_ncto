const { tagUploadQueue } = require('../config/queue');
const { processApprovedPaymentFile } = require('../services/approvedPaymentUpload.service');
const { PaymentTag } = require('../models/paymentTag.model');
const { unlinkSync, existsSync } = require('fs');
const logger = require('../config/logger');

const processApprovedPaymentUpload = async (job) => {
  const { localFilePath, reliefId, tag, fileType, userId, paymentTagId } = job.data;

  if (!localFilePath || !reliefId || !tag) {
    throw new Error('localFilePath, reliefId, and tag are required');
  }

  await PaymentTag.sync({ alter: true });

  const markTag = async (fields) => {
    if (!paymentTagId) return;
    await PaymentTag.update(fields, { where: { id: paymentTagId } });
  };

  try {
    await markTag({ status: 'active', error: null });
    await job.progress({ percentage: 0, stage: 'starting' });

    const summary = await processApprovedPaymentFile({
      filePath: localFilePath,
      fileType,
      reliefId: Number(reliefId),
      tag: String(tag).trim(),
      onProgress: async (progress) => {
        await job.progress(progress);
      },
    });

    await markTag({ status: 'completed', summary, error: null });

    logger.info(
      `[tag_upload] job=${job.id} userId=${userId} reliefId=${reliefId} tag=${tag} ` +
        `distinct=${summary.cumulativeUniqueProcessed} tagUpdated=${summary.totalTagUpdated}`
    );

    return {
      type: 'approved-for-payment',
      reliefId: Number(reliefId),
      tag: String(tag).trim(),
      userId,
      summary,
    };
  } catch (err) {
    await markTag({ status: 'failed', error: err?.message || String(err) });
    throw err;
  } finally {
    if (localFilePath && existsSync(localFilePath)) {
      try {
        unlinkSync(localFilePath);
        logger.info(`[tag_upload] Deleted temp file ${localFilePath}`);
      } catch (unlinkErr) {
        logger.error(`[tag_upload] Failed to delete temp file: ${unlinkErr.message}`);
      }
    }
  }
};

tagUploadQueue.process('upload-approved-for-payment', 1, processApprovedPaymentUpload);

module.exports = {
  processApprovedPaymentUpload,
};
