const express = require('express');
const authRoute = require('./auth.route');
const userRoute = require('./user.route');
const docsRoute = require('./docs.route');
const config = require('../../config/config');
const messageTemplateRoute = require('./message_template.route');
const variableRoute = require('./variable.route');
const roleRoute = require('./role.route');
const permissionRoute = require('./permission.route');
const uploadRoute = require('./upload.route');
const countryRoute = require('./country.route');
const cityRoute = require('./city.route');
const stateRoute = require('./state.route');
const categoryRoute = require('./category.route');
const reliefRoute = require('./relief.route');
const regionRoute = require('./region.route');
const reliefSponsorRoute = require('./reliefSponsor.route');
const beneficiaryRoute = require('./beneficiary.route');
const reviewRoute = require('./review.route');


const router = express.Router();

const defaultRoutes = [
  {
    path: '/auth',
    route: authRoute,
  },
  {
    path: '/users',
    route: userRoute,
  },
  {
    path: '/variables',
    route: variableRoute,
  },
  {
    path: '/message-templates',
    route: messageTemplateRoute,
  },
  {
    path: '/roles',
    route: roleRoute,
  },
  {
    path: '/permissions',
    route: permissionRoute,
  },
  {
    path: '/uploads',
    route: uploadRoute,
  },
  {
    path: '/countries',
    route: countryRoute,
  },
  {
    path: '/cities',
    route: cityRoute,
  },
  {
    path: '/states',
    route: stateRoute,
  },
  {
    path: '/categories',
    route: categoryRoute,
  },
  {
    path: '/reliefs',
    route: reliefRoute,
  },
  {
    path: '/regions',
    route: regionRoute,
  },
  {
    path: '/sponsors',
    route: reliefSponsorRoute,
  },
  {
    path: '/beneficiaries',
    route: beneficiaryRoute,
  },
  {
    path: '/reviews',
    route: reviewRoute,
  },
];

const devRoutes = [
  // routes available only in development mode
  {
    path: '/docs',
    route: docsRoute,
  },
];

defaultRoutes.forEach((route) => {
  router.use(route.path, route.route);
});

/* istanbul ignore next */
if (config.env === 'development') {
  devRoutes.forEach((route) => {
    router.use(route.path, route.route);
  });
}

module.exports = router;
