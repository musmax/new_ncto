const { sequelize } = require('../config/database');
const logger = require('../config/logger');

/**
 * Script to add departmentId column to users table
 * Run this script once to update the database schema
 */
async function addDepartmentIdToUsers() {
  try {
    await sequelize.authenticate();
    logger.info('Database connection established');

    // Add departmentId column to users table (without foreign key constraint to avoid "too many keys" error)
    // We'll add just the column and index, but not the foreign key constraint
    await sequelize.query(`
      ALTER TABLE \`users\`
      ADD COLUMN \`departmentId\` INTEGER NULL;
    `);

    // Add index separately (only if it doesn't already exist)
    try {
      await sequelize.query(`
        CREATE INDEX \`users_departmentId_idx\` ON \`users\` (\`departmentId\`);
      `);
      logger.info('Successfully added index on departmentId column');
    } catch (indexError) {
      if (indexError.message.includes('Duplicate key name')) {
        logger.warn('Index users_departmentId_idx already exists');
      } else {
        throw indexError;
      }
    }

    logger.info('Successfully added departmentId column to users table (without foreign key constraint)');
    logger.warn('Note: Foreign key constraint was not added to avoid "too many keys" error. Referential integrity will be handled at application level.');

    process.exit(0);
  } catch (error) {
    if (error.message.includes('Duplicate column name')) {
      logger.warn('Column departmentId already exists in users table');
      process.exit(0);
    } else {
      logger.error('Error adding departmentId column:', error);
      process.exit(1);
    }
  }
}

addDepartmentIdToUsers();

