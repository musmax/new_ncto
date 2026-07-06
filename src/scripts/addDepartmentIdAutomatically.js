const { sequelize } = require('../config/database');

async function addColumn() {
  try {
    await sequelize.authenticate();
    console.log('✅ Connected to database');

    const queryInterface = sequelize.getQueryInterface();
    
    // Check if column exists
    const tableDescription = await queryInterface.describeTable('users');
    
    if (tableDescription.departmentId) {
      console.log('✅ Column departmentId already exists');
      await sequelize.close();
      return;
    }

    // Add the column using QueryInterface (this won't create FK constraint)
    await queryInterface.addColumn('users', 'departmentId', {
      type: require('sequelize').DataTypes.INTEGER,
      allowNull: true,
    });

    console.log('✅ Successfully added departmentId column to users table');
    console.log('✅ No foreign key constraint was created (to avoid "too many keys" error)');
    
    await sequelize.close();
  } catch (error) {
    console.error('❌ Error:', error.message);
    if (error.message.includes('Duplicate column') || error.message.includes('already exists')) {
      console.log('✅ Column already exists');
    }
    await sequelize.close();
    process.exit(1);
  }
}

addColumn().then(() => {
  console.log('✅ Script completed successfully');
  process.exit(0);
}).catch((err) => {
  console.error('❌ Script failed:', err);
  process.exit(1);
});

