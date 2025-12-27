const Joi = require('joi');

const fetchAllBeneficiaries = {
  query: Joi.object().keys({
    surname: Joi.string(),
    firstName: Joi.string(),
    otherName: Joi.string(),
    nin: Joi.string().length(11),
    bvn: Joi.string().length(11),
    telephoneNo: Joi.string(),
    bankName: Joi.string(),
    accountNo: Joi.string(),
    relationship: Joi.string(),
    sex: Joi.string().valid('male', 'female'),
    stateOfOrigin: Joi.string(),
    cityOfOrigin: Joi.string(),
    stateOfResidence: Joi.string(),
    cityOfResidence: Joi.string(),
    page: Joi.number().min(1),
    paginate: Joi.number().min(1),
    sortBy: Joi.string().valid('createdAt', 'updatedAt', 'surname', 'firstName').default('createdAt'),
    sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
  }),
};

const fetchBeneficiaryById = {
  params: Joi.object().keys({
    beneficiaryId: Joi.number().required(),
  }),
};

const createBeneficiary = {
  body: Joi.object().keys({
    surname: Joi.string().required(),
    firstName: Joi.string().required(),
    otherName: Joi.string(),
    address: Joi.string(),
    dob: Joi.date().iso().required(),
    fullName: Joi.string(),
    sex: Joi.string().valid('male', 'female'),
    relationship: Joi.string(),
    nidhh: Joi.string(),
    nin: Joi.string().length(11).required(),
    bvn: Joi.string().length(11).required(),
    telephoneNo: Joi.string().required(),
    bankName: Joi.string().required(),
    accountName: Joi.string().required(),
    accountNo: Joi.string().required(),
    stateOfOrigin: Joi.string(),
    cityOfOrigin: Joi.string(),
    stateOfResidence: Joi.string(),
    cityOfResidence: Joi.string(),
  }),
};

module.exports = {
  fetchAllBeneficiaries,
  fetchBeneficiaryById,
  createBeneficiary,
};


