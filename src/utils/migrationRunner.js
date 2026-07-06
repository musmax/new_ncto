const logger = require('../config/logger');
const { execSync } = require('child_process');

/**
 * Run database migrations with fallback strategies
 */
const runMigrations = async () => {
  // Skip migrations in test environment
  const config = require('../config/config');
  if (config.env === 'test') {
    logger.info('⏭️ Skipping migrations in test environment'.yellow);
    return;
  }

  try {
    logger.info('🔄 Running database migrations...'.bgBlue);

    // Try npx first (will install if needed)
    try {
      execSync('npx sequelize-cli db:migrate', {
        stdio: 'inherit',
        cwd: process.cwd(),
        timeout: 30000,
      });
      logger.info('✅ Database migrations completed successfully'.bgGreen);
    } catch (npxError) {
      // Fallback to local installation
      try {
        execSync('./node_modules/.bin/sequelize db:migrate', {
          stdio: 'inherit',
          cwd: process.cwd(),
          timeout: 30000,
        });
        logger.info('✅ Database migrations completed successfully'.bgGreen);
      } catch (localError) {
        const errorMessage = localError.message || localError;

        // Check if migrations are already up to date
        if (
          errorMessage.includes('No migrations were executed') ||
          errorMessage.includes('executed') ||
          errorMessage.includes('already been run') ||
          errorMessage.includes('No pending migrations')
        ) {
          logger.info('✅ Database migrations are up to date'.bgGreen);
        } else {
          logger.error('❌ Migration error:', errorMessage);
          logger.info('Continuing application startup...'.yellow);
        }
      }
    }
  } catch (error) {
    logger.error('❌ Critical migration error:', error.message);
    logger.info('Continuing application startup anyway...'.yellow);
  }
};

module.exports = {
  runMigrations,
};
