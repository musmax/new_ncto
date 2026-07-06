const { sequelize } = require('../config/database');

async function verifyColumn() {
  try {
    await sequelize.authenticate();
    
    const [results] = await sequelize.query(`
      SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE
      FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_SCHEMA = DATABASE() 
      AND TABLE_NAME = 'users' 
      AND COLUMN_NAME = 'departmentId'
    `);

    if (results.length > 0) {
      console.log('✅ Column departmentId EXISTS in users table');
      console.log('Details:', results[0]);
    } else {
      console.log('❌ Column departmentId DOES NOT EXIST in users table');
      console.log('\nRun this SQL command to add it:');
      console.log('ALTER TABLE `users` ADD COLUMN `departmentId` INTEGER NULL;');
    }
    
    await sequelize.close();
    process.exit(0);
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

verifyColumn();

