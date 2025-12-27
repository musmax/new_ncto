const { sequelize } = require('../config/database');

/**
 * Script to update the tokens table ENUM to include 'loginToken'
 * Run this once to update your database schema
 */
const updateTokenEnum = async () => {
  try {
    console.log('Connecting to database...');
    await sequelize.authenticate();
    console.log('✅ Database connection established');
    
    console.log('Updating tokens table ENUM...');
    
    // Alter the ENUM column to include 'loginToken'
    const [results] = await sequelize.query(`
      ALTER TABLE tokens 
      MODIFY COLUMN type ENUM('refresh', 'resetPassword', 'verifyEmail', 'loginToken') NOT NULL;
    `);
    
    console.log('✅ Successfully updated tokens table ENUM to include loginToken');
    await sequelize.close();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error updating tokens table:');
    console.error('Message:', error.message);
    if (error.original) {
      console.error('Original error:', error.original.message);
    }
    console.error('Full error:', error);
    try {
      await sequelize.close();
    } catch (closeError) {
      // Ignore close errors
    }
    process.exit(1);
  }
};

// Run the update
updateTokenEnum();

