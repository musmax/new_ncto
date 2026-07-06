/** Default rows per Remita bulk chunk for all payment initiation workers. */
const DEFAULT_PAYMENT_CHUNK_SIZE = 1000;

const MIN_PAYMENT_CHUNK_SIZE = 100;
const MAX_PAYMENT_CHUNK_SIZE = 5000;

/**
 * @param {number|string|undefined|null} value // check if this is required
 * @returns {number}
 */
const resolvePaymentChunkSize = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n) || n < MIN_PAYMENT_CHUNK_SIZE) {
    return DEFAULT_PAYMENT_CHUNK_SIZE;
  }
  return Math.min(MAX_PAYMENT_CHUNK_SIZE, Math.floor(n));
};

module.exports = {
  DEFAULT_PAYMENT_CHUNK_SIZE,
  MIN_PAYMENT_CHUNK_SIZE,
  MAX_PAYMENT_CHUNK_SIZE,
  resolvePaymentChunkSize,
};
