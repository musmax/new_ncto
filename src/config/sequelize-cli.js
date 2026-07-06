const config = require('./config');

module.exports = {
    development: {
        url: config.sequelize.url,
        dialect: 'mysql',
    },
    test: {
        url: config.sequelize.url,
        dialect: 'mysql',
    },
    production: {
        url: config.sequelize.url,
        dialect: 'mysql',
    },
};
