/* eslint-disable no-console */
const { sequelize } = require('../config/database');
const { Region } = require('../models/region.model');

// Adjust titles/acronyms if you use a different partitioning
const REGIONS = [
  { title: 'North Central', description: 'North Central region of Nigeria', acronym: 'NC' },
  { title: 'North East', description: 'North Eastern region of Nigeria', acronym: 'NE' },
  { title: 'North West', description: 'North Western region of Nigeria', acronym: 'NW' },
  { title: 'South East', description: 'South Eastern region of Nigeria', acronym: 'SE' },
  { title: 'South South', description: 'South Southern region of Nigeria', acronym: 'SS' },
  { title: 'South West', description: 'South Western region of Nigeria', acronym: 'SW' },
];

async function seedRegions() {
  try {
    await sequelize.authenticate();
    console.log('Database connection has been established successfully.');

    for (const region of REGIONS) {
      const [record, created] = await Region.findOrCreate({
        where: { title: region.title },
        defaults: region,
      });
      console.log(
        `${created ? 'Created' : 'Exists'} region: ${record.title} (${record.acronym || ''})`
      );
    }

    console.log('Region seeding completed.');
    process.exit(0);
  } catch (error) {
    console.error('Unable to seed regions:', error);
    process.exit(1);
  }
}

seedRegions();


