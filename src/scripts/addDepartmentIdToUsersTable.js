const { sequelize } = require('../config/database');
const { QueryTypes } = require('sequelize');

async function addDepartmentIdColumn() {
  try {
    console.log('Connecting to database...');
    await sequelize.authenticate();
    console.log('✅ Database connection established');

    // Check if column already exists
    const [results] = await sequelize.query(`
      SELECT COLUMN_NAME 
      FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_SCHEMA = DATABASE() 
      AND TABLE_NAME = 'users' 
      AND COLUMN_NAME = 'departmentId'
    `, { type: QueryTypes.SELECT });

    if (results && results.length > 0) {
      console.log('✅ Column departmentId already exists in users table');
      await sequelize.close();
      process.exit(0);
    }

    console.log('Adding departmentId column to users table...');
    
    // Add departmentId column WITHOUT foreign key constraint
    await sequelize.query(`
      ALTER TABLE \`users\` 
      ADD COLUMN \`departmentId\` INTEGER NULL
    `);

    console.log('✅ Successfully added departmentId column to users table');
    console.log('Note: Foreign key constraint was not added to avoid "too many keys" error');
    
    await sequelize.close();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    if (error.message.includes('Duplicate column name') || error.message.includes('already exists')) {
      console.log('✅ Column departmentId already exists in users table');
      await sequelize.close();
      process.exit(0);
    } else {
      console.error('Full error:', error);
      await sequelize.close();
      process.exit(1);
    }
  }
}

addDepartmentIdColumn();

