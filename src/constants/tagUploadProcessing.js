/**
 * Tag upload / paidCycle CSV processing tuning.
 *
 * pendingFlushSize — CSV rows buffered before one DB round-trip (match Workbench ~5k batches).
 * sqlUpdateChunk    — rows per CASE UPDATE statement (smaller than flush; limits SQL packet size).
 */
const PENDING_FLUSH_SIZE = 5000;
const SQL_UPDATE_CHUNK = 1000;

module.exports = {
  PENDING_FLUSH_SIZE,
  SQL_UPDATE_CHUNK,
};
