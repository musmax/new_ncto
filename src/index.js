const app = require('./app');
const config = require('./config/config');
const logger = require('./config/logger');

const { sequelize } = require('./config/database');
const { association } = require('./models');
const { initializeDatabase } = require('./utils/MockData');
const { Beneficiary } = require('./models/beneficiary.model');
const { runMigrations } = require('./utils/migrationRunner');
const { Relief } = require('./models/relief.model');
const { ReliefExpansionRate } = require('./models/relief_expansion_rate.model');
const { User } = require('./models/user.model');
const { Organisation } = require('./models/organisation.model');
const { ReliefPaymentScheduler } = require('./models/reliefPaymentScheduler.model');
const { Review } = require('./models/review.model');
const { Payment } = require('./models/payment.model');
const { PaymentApproval } = require('./models/payment_approval.model');
const { AdminReview } = require('./models/adminReview.model');
const { ReliefPaymentSchedulerBeneficiary } = require('./models/reliefPaymentSchedulerBeneficiary.model');
const { seedStates } = require('./services/state.service');
const { Role } = require('./models/role.model');
const { BeneficiaryIntervention } = require('./models/beneficiaryIntervention.model');
const { ReliefPaymentApprovalBeneficiary } = require('./models/reliefPaymentApprovalBeneficiary.model');
const { NewBeneficiary } = require('./models/new_beneficiary.model');
const { NewInterventionBeneficiary } = require('./models/newInterventionBeneficiary.model');
const { RealBeneficiary } = require('./models/real_beneficiary.model');
const { NewPayment } = require('./models/new_payment.model');
const { GrmIssue } = require('./models/grmIssue.model');

// Initialize job queues
require('./jobs/beneficiaryUpload.job');
require('./jobs/approvedPaymentUpload.job');
require('./jobs/paymentProcessing.job');
require('./jobs/csvPendingPayment.job');
require('./jobs/dbPendingPayment.job');

let server;

const startServer = async () => {
  try {
    // authenticate database
    await sequelize.authenticate();
    logger.info('Database connection established successfully'.bgRed);

    // Run migrations first
    // await runMigrations(); 

    // Initialize associations
    association();

    // Do not call individual Model.sync() here: `sequelize.sync({ alter: true })` below already
    // syncs every registered model (including NewPayment with realBeneficiaryId). Extra syncs
    // without await race the global sync and can obscure errors.

    // ReliefPaymentScheduler.sync({
    //   alter: true,  
    // });   

    // PaymentApproval.sync({
    //   alter: true,
    // }); 
    logger.info('Table synced successfully'.bgGreen);

    // GrmIssue.sync({
    //   alter: true, 
    // });   

    // NewPayment.sync({ 
    //   alter: true,
    // });    

    // Review.sync - use migrations instead; alter: true can fail on existing data/FKs
    // npx sequelize-cli db:migrate

    // // Sync database schema if needed
    if (config.env !== 'production') {
      await sequelize.sync({
        // alter: true, 
      });
      logger.info('Database schema synced successfully with data'.bgBlue);    
    }

    // // Initialize database with seed data if needed
    if (config.env !== 'test' && config.env !== 'production') {
      try {
        // seedStates();
        await initializeDatabase();
        logger.info('Database initialization complete'.bgBlue);
      } catch (error) {
        logger.error('❌ Database initialization error:'.red);
        logger.error('Error type:'.yellow, typeof error);
        logger.error('Error constructor:'.yellow, error?.constructor?.name);

        // Try multiple ways to get error message
        const errorMessage = error?.message || error?.toString() || String(error) || 'Unknown error';
        logger.error('Error message:'.yellow, errorMessage);

        if (error?.stack) {
          logger.error('Stack trace:'.yellow, error.stack);
        }

        // Try to stringify the error
        try {
          const errorDetails = {
            message: error?.message,
            name: error?.name,
            stack: error?.stack,
            ...error
          };
          logger.error('Full error details:'.yellow, JSON.stringify(errorDetails, null, 2));
        } catch (stringifyError) {
          logger.error('Could not stringify error:'.yellow, stringifyError?.message);
        }

        // Don't exit - let the server start anyway
        logger.info('Continuing server startup despite initialization error...'.yellow);
      }
    }

    server = app.listen(config.port, () => {
      logger.info(`Server running on port: ${config.port}`.cyan);
    });
  } catch (error) {
    logger.error('❌ Failed to start application:', error?.message || error);
    const sqlDetail =
      error?.parent?.sqlMessage || error?.parent?.message || error?.original?.sqlMessage || error?.sql;
    if (sqlDetail) {
      logger.error('MySQL detail:', sqlDetail);
    }
    if (error?.code === 'ETIMEDOUT' || error?.message?.includes('ETIMEDOUT')) {
      logger.error('Connection timeout. Check: 1) Database (MySQL) reachable and credentials in .env 2) Redis reachable if using queues (REDIS_HOST, REDIS_PORT)');
    }
    if (error?.stack) logger.error(error.stack);
    process.exit(1);
  }
};

// Start the server
startServer();

const exitHandler = () => {
  if (server) {
    server.close(() => {
      logger.info('Server closed');
      process.exit(1);
    });
  } else {
    process.exit(1);
  }
};

const unexpectedErrorHandler = (error) => {
  logger.error(error);
  exitHandler();
};

process.on('uncaughtException', unexpectedErrorHandler);
process.on('unhandledRejection', unexpectedErrorHandler);

process.on('SIGTERM', () => {
  logger.info('SIGTERM received');
  if (server) {
    server.close();
  }
});
