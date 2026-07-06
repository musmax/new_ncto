const { sequelize } = require('../config/database');
const logger = require('../config/logger');

/**
 * Script to add departmentId column to users table WITHOUT foreign key constraint
 * This avoids the "too many keys" MySQL error
 */
async function addDepartmentIdColumn() {
  try {
    await sequelize.authenticate();
    logger.info('Database connection established');

    // Check if column already exists
    const [results] = await sequelize.query(`
      SELECT COLUMN_NAME 
      FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_SCHEMA = DATABASE() 
      AND TABLE_NAME = 'users' 
      AND COLUMN_NAME = 'departmentId'
    `);

    if (results.length > 0) {
      console.log('✅ Column departmentId already exists in users table');
      logger.info('Column departmentId already exists in users table');
      process.exit(0);
    }

    // Add departmentId column WITHOUT foreign key constraint
    await sequelize.query(`
      ALTER TABLE \`users\` 
      ADD COLUMN \`departmentId\` INTEGER NULL
    `);

    console.log('✅ Successfully added departmentId column to users table (without foreign key constraint)');
    console.log('Note: Foreign key constraint was not added to avoid "too many keys" error');
    logger.info('Successfully added departmentId column to users table (without foreign key constraint)');
    logger.info('Note: Foreign key constraint was not added to avoid "too many keys" error');
    logger.info('Referential integrity will be handled at application level');

    process.exit(0);
  } catch (error) {
    logger.error('Error adding departmentId column:', error.message);
    if (error.message.includes('Duplicate column name') || error.message.includes('already exists')) {
      logger.warn('Column departmentId already exists in users table');
      process.exit(0);
    } else {
      logger.error('Full error:', error);
      process.exit(1);
    }
  }
}

addDepartmentIdColumn();

