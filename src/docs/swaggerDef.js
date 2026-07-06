const { version } = require('../../package.json');
const config = require('../config/config');

const swaggerDef = {
  openapi: '3.0.0',
  info: {
    title: 'NCTO Relief API Documentation',
    version,
    license: {
      name: 'MIT',
      url: 'kendam/node-express-boilerplate-sequelize/blob/master/LICENSE',
    },
  },
  servers: [
    {
      url: `http://localhost:${config.port}/v1`,
    },
    {
      url: `https://nctoadmin.webhostingng.org/v1`,
    },
    {
      url: `https://new-ncto-backend.onrender.com/v1`,
    },
    {
      url: `https://new-ncto-backend-wltn.onrender.com/v1`,
    },
  ],
};

module.exports = swaggerDef;
