const httpStatus = require('http-status');
const crypto = require('crypto');
const { User } = require('../models/user.model');
const { Beneficiary } = require('../models/beneficiary.model');
const ApiError = require('../utils/ApiError');
const { buildWhereCondition } = require('../utils/FilterSort');

/**
 * Fetch all beneficiaries
 */
const fetchAllBeneficiaries = async (filter, options) => {
  const where = buildWhereCondition({ ...filter });
  const { docs, pages, total } = await Beneficiary.paginate({
    where,
    ...options,
    order: [[options.sortBy, options.sortOrder]],
  });
  return {
    beneficiaries: docs,
    pagination: {
      limit: options.paginate,
      page: options.page,
      totalResults: total,
      totalPages: pages,
    },
  };
};

/**
 * Helper to ensure NIN/BVN uniqueness
 */
const checkNinAndBvnUnique = async ({ nin, bvn }) => {
  if (nin) {
    const existingNin = await User.findOne({ where: { nin } });
    if (existingNin) {
      throw new ApiError(httpStatus.BAD_REQUEST, 'NIN already exists');
    }
  }
  if (bvn) {
    const existingBvn = await User.findOne({ where: { bvn } });
    if (existingBvn) {
      throw new ApiError(httpStatus.BAD_REQUEST, 'BVN already exists');
    }
  }
};

/**
 * Fetch a beneficiary by id
 */
const fetchBeneficiaryById = async (id) => {
  return Beneficiary.findByPk(id);
};

/**
 * Create beneficiary
 * We auto-generate email, username and use a default password
 */
const createBeneficiary = async (body) => {
  const {
    surname,
    firstName,
    otherName,
    address,
    dob,
    fullName,
    sex,
    relationship,
    nidhh,
    nin,
    bvn,
    telephoneNo,
    bankName,
    accountName,
    accountNo,
    stateOfOrigin,
    cityOfOrigin,
    stateOfResidence,
    cityOfResidence,
  } = body;

  await checkNinAndBvnUnique({ nin, bvn });

  const random = crypto.randomBytes(4).toString('hex');
  const base = `${(firstName || surname || 'beneficiary')}${random}`.toLowerCase().replace(/\s+/g, '');

  const username = base;
  const email = `${base}@beneficiary.local`;
  const password = 'password1'; // meets password policy: letters + number

  const user = await User.create({
    firstName,
    lastName: surname,
    username,
    email,
    password,
    phoneNumber: telephoneNo,
    nin,
    bvn,
    dateOfBirth: dob,
    userType: 'user',
    isEmailVerified: false,
  });

  const beneficiaryFullName =
    fullName || [surname, firstName, otherName].filter((p) => !!p).join(' ');

  const beneficiary = await Beneficiary.create({
    surname,
    firstName,
    otherName,
    fullName: beneficiaryFullName,
    address,
    dob,
    sex,
    relationship,
    nidhh,
    nin,
    bvn,
    telephoneNo,
    bankName,
    accountName,
    accountNo,
    stateOfOrigin,
    cityOfOrigin,
    stateOfResidence,
    cityOfResidence,
    userId: user.id,
  });

  return beneficiary;
};

module.exports = {
  fetchAllBeneficiaries,
  fetchBeneficiaryById,
  createBeneficiary,
};

