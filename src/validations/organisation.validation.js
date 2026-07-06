const Joi = require('joi');

const fetchAllOrganisations = {
  query: Joi.object().keys({
    name: Joi.string(),
    industry: Joi.string(),
    size: Joi.string().valid('small', 'medium', 'large', 'enterprise'),
    isActive: Joi.boolean(),
    hasPendingReliefAwaitingNctoApproval: Joi.boolean(),
    page: Joi.number().min(1),
    paginate: Joi.number().min(1),
    sortBy: Joi.string().valid('createdAt', 'updatedAt', 'name', 'industry', 'size').default('createdAt'),
    sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
  }),
};

const fetchOrganisationById = {
  params: Joi.object().keys({
    organisationId: Joi.number().required(),
  }),
};

const createOrganisation = {
  body: Joi.object().keys({
    name: Joi.string().required(),
    description: Joi.string(),
    logo: Joi.string().uri(),
    website: Joi.string().uri(),
    industry: Joi.string(),
    size: Joi.string().valid('small', 'medium', 'large', 'enterprise'),
    address: Joi.string(),
    phone: Joi.string(),
    email: Joi.string().email(),
    isActive: Joi.boolean(),
  }),
};

const updateOrganisationById = {
  params: Joi.object().keys({
    organisationId: Joi.number().required(),
  }),
  body: Joi.object()
    .keys({
      name: Joi.string(),
      description: Joi.string(),
      logo: Joi.string().uri(),
      website: Joi.string().uri(),
      industry: Joi.string(),
      size: Joi.string().valid('small', 'medium', 'large', 'enterprise'),
      address: Joi.string(),
      phone: Joi.string(),
      email: Joi.string().email(),
      isActive: Joi.boolean(),
    })
    .min(1),
};

const deleteOrganisationById = {
  params: Joi.object().keys({
    organisationId: Joi.number().required(),
  }),
};

const addUserToOrganisation = {
  params: Joi.object().keys({
    organisationId: Joi.number().required(),
  }),
  body: Joi.array().items(Joi.object().keys({
    firstName: Joi.string().required(),
    lastName: Joi.string().required(),
    email: Joi.string().email().required(),
    username: Joi.string().required(),
    password: Joi.string().required(),
    role: Joi.number().required(),
  })).min(1).required(),
};

const removeUserFromOrganisation = {
  body: Joi.array().items(Joi.object().keys({
    userId: Joi.number().required(),
    organisationId: Joi.number().required(),
  })).min(1).required(),
};

const changeUserRole = {
  params: Joi.object().keys({
    organisationId: Joi.number().required(),
  }),
  body: Joi.object().keys({
    userId: Joi.number().required(),
    roleId: Joi.number().required(),
  })
};

module.exports = {
  fetchAllOrganisations,
  fetchOrganisationById,
  createOrganisation,
  updateOrganisationById,
  deleteOrganisationById,
  addUserToOrganisation,
  removeUserFromOrganisation,
  changeUserRole,
};
