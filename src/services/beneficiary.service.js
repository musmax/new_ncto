const httpStatus = require('http-status');
const crypto = require('crypto');
const { User } = require('../models/user.model');
const { Beneficiary } = require('../models/beneficiary.model');
const ApiError = require('../utils/ApiError');
const { buildWhereCondition } = require('../utils/FilterSort');
const { RealBeneficiary } = require('../models/real_beneficiary.model');

/**
 * Fetch all beneficiaries
 */
const fetchAllBeneficiaries = async (filter, options = {}) => {
  const where = buildWhereCondition({ ...filter });

  const page = Math.max(1, Number.parseInt(options.page, 10) || 1);
  const paginate = Math.min(100, Math.max(1, Number.parseInt(options.paginate, 10) || 25));
  const sortBy =
    RealBeneficiary.rawAttributes && RealBeneficiary.rawAttributes[options.sortBy]
      ? options.sortBy
      : 'createdAt';
  const sortOrder = String(options.sortOrder || 'desc').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  const { docs, pages, total } = await RealBeneficiary.paginate({
    where,
    page,
    paginate,
    order: [[sortBy, sortOrder]],
  });

  return {
    beneficiaries: docs,
    pagination: {
      limit: paginate,
      page,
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
 * Check if beneficiary already exists by NIN/BVN or by name combination
 * @param {Object} beneficiaryData - Beneficiary data to check
 * @returns {Promise<Object|null>} Existing beneficiary if found, null otherwise
 */
const checkDuplicateBeneficiary = async (beneficiaryData) => {
  const { nin, bvn, firstName, surname, otherName } = beneficiaryData;
  const { Op } = require('sequelize');

  // Check 1: By NIN or BVN
  if (nin || bvn) {
    const whereCondition = {};
    if (nin) whereCondition.nin = nin.trim();
    if (bvn) whereCondition.bvn = bvn.trim();

    const existingByNinBvn = await RealBeneficiary.findOne({
      where: whereCondition,
    });

    if (existingByNinBvn) {
      return existingByNinBvn;
    }
  }

  // Check 2: By firstName + surname + otherName combination
  if (firstName && surname) {
    const trimmedFirstName = firstName.trim();
    const trimmedSurname = surname.trim();
    const trimmedOtherName = otherName ? otherName.trim() : null;

    // Build where condition for name matching
    let nameWhere;

    // If otherName exists, include it in the check
    if (trimmedOtherName) {
      nameWhere = {
        firstName: trimmedFirstName,
        surname: trimmedSurname,
        otherName: trimmedOtherName,
      };
    } else {
      // If otherName is null/empty, check for records where otherName is also null or empty
      nameWhere = {
        [Op.and]: [
          { firstName: trimmedFirstName },
          { surname: trimmedSurname },
          {
            [Op.or]: [
              { otherName: null },
              { otherName: '' },
            ],
          },
        ],
      };
    }

    const existingByName = await RealBeneficiary.findOne({
      where: nameWhere,
    });

    if (existingByName) {
      return existingByName;
    }
  }

  return null;
};

/**
 * Batch check for duplicates in both User and Beneficiary tables
 * @param {Array<Object>} records - Array of beneficiary records to check
 * @returns {Promise<Object>} Map of existing users and beneficiaries
 */
const batchCheckDuplicates = async (records) => {
  const { Op } = require('sequelize');
  const existingMap = {
    users: new Map(), // Map: record index -> { user, type: 'user' }
    beneficiaries: new Map(), // Map: record index -> { beneficiary, type: 'beneficiary' }
  };

  // Extract all NINs and BVNs
  const allNins = records.map(r => r.nin).filter(Boolean).map(n => n.trim());
  const allBvns = records.map(r => r.bvn).filter(Boolean).map(b => b.trim());

  // Batch check by NIN/BVN in Beneficiary table
  if (allNins.length > 0 || allBvns.length > 0) {
    const beneficiaryWhere = {
      [Op.or]: [
        ...(allNins.length > 0 ? [{ nin: { [Op.in]: allNins } }] : []),
        ...(allBvns.length > 0 ? [{ bvn: { [Op.in]: allBvns } }] : []),
      ],
    };

    const existingBeneficiaries = await RealBeneficiary.findAll({
      where: beneficiaryWhere,
    });

    // Map beneficiaries by NIN/BVN
    const beneficiaryMap = new Map();
    existingBeneficiaries.forEach(b => {
      if (b.nin) beneficiaryMap.set(b.nin.trim(), b);
      if (b.bvn) beneficiaryMap.set(b.bvn.trim(), b);
    });

    // Check records against beneficiary map
    records.forEach((record, index) => {
      if (record.nin && beneficiaryMap.has(record.nin.trim())) {
        const foundBeneficiary = beneficiaryMap.get(record.nin.trim());
        // Verify the beneficiary actually exists in database
        if (foundBeneficiary && foundBeneficiary.id) {
          existingMap.beneficiaries.set(index, {
            beneficiary: foundBeneficiary,
            type: 'beneficiary',
          });
        }
      } else if (record.bvn && beneficiaryMap.has(record.bvn.trim())) {
        const foundBeneficiary = beneficiaryMap.get(record.bvn.trim());
        // Verify the beneficiary actually exists in database
        if (foundBeneficiary && foundBeneficiary.id) {
          existingMap.beneficiaries.set(index, {
            beneficiary: foundBeneficiary,
            type: 'beneficiary',
          });
        }
      }
    });
  }

  // Batch check by NIN/BVN in User table (for users without beneficiaries)
  if (allNins.length > 0 || allBvns.length > 0) {
    const userWhere = {
      [Op.or]: [
        ...(allNins.length > 0 ? [{ nin: { [Op.in]: allNins } }] : []),
        ...(allBvns.length > 0 ? [{ bvn: { [Op.in]: allBvns } }] : []),
      ],
    };

    const existingUsers = await User.findAll({
      where: userWhere,
    });

    // Get all userIds that have beneficiaries
    const beneficiaryUserIds = await RealBeneficiary.findAll({
      attributes: ['userId'],
      where: {
        userId: { [Op.in]: existingUsers.map(u => u.id) },
      },
      raw: true,
    });
    const beneficiaryUserIdSet = new Set(beneficiaryUserIds.map(b => b.userId));

    // Filter users that don't have beneficiaries
    const usersWithoutBeneficiaries = existingUsers.filter(u => !beneficiaryUserIdSet.has(u.id));

    // Map users by NIN/BVN
    const userMap = new Map();
    usersWithoutBeneficiaries.forEach(u => {
      if (u.nin) userMap.set(u.nin.trim(), u);
      if (u.bvn) userMap.set(u.bvn.trim(), u);
    });

    // Check records against user map (only if not already found as beneficiary)
    records.forEach((record, index) => {
      if (!existingMap.beneficiaries.has(index)) {
        if (record.nin && userMap.has(record.nin.trim())) {
          existingMap.users.set(index, {
            user: userMap.get(record.nin.trim()),
            type: 'user',
          });
        } else if (record.bvn && userMap.has(record.bvn.trim())) {
          existingMap.users.set(index, {
            user: userMap.get(record.bvn.trim()),
            type: 'user',
          });
        }
      }
    });
  }

  // Batch check by name combination (for records not found by NIN/BVN)
  const nameChecks = [];
  records.forEach((record, index) => {
    if (!existingMap.beneficiaries.has(index) && !existingMap.users.has(index)) {
      if (record.firstName && record.surname) {
        nameChecks.push({ record, index });
      }
    }
  });

  // Check name combinations in Beneficiary table
  for (const { record, index } of nameChecks) {
    const trimmedFirstName = record.firstName.trim();
    const trimmedSurname = record.surname.trim();
    const trimmedOtherName = record.otherName ? record.otherName.trim() : null;

    let nameWhere;
    if (trimmedOtherName) {
      nameWhere = {
        firstName: trimmedFirstName,
        surname: trimmedSurname,
        otherName: trimmedOtherName,
      };
    } else {
      nameWhere = {
        [Op.and]: [
          { firstName: trimmedFirstName },
          { surname: trimmedSurname },
          {
            [Op.or]: [
              { otherName: null },
              { otherName: '' },
            ],
          },
        ],
      };
    }

    const existingBeneficiary = await RealBeneficiary.findOne({
      where: nameWhere,
    });

    if (existingBeneficiary) {
      existingMap.beneficiaries.set(index, {
        beneficiary: existingBeneficiary,
        type: 'beneficiary',
      });
    } else {
      // Check in User table - need to check if user has beneficiary
      const existingUser = await User.findOne({
        where: {
          firstName: trimmedFirstName,
          lastName: trimmedSurname,
        },
      });

      if (existingUser) {
        // Check if this user has a beneficiary
        const hasBeneficiary = await RealBeneficiary.findOne({
          where: { userId: existingUser.id },
        });

        if (!hasBeneficiary) {
          existingMap.users.set(index, {
            user: existingUser,
            type: 'user',
          });
        }
      }
    }
  }

  return existingMap;
};

/**
 * Fetch a beneficiary by id
 */
const fetchBeneficiaryById = async (id) => {
  return RealBeneficiary.findByPk(id);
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

  const beneficiary = await RealBeneficiary.create({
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

/**
 * Bulk verify beneficiaries
 * @param {Array<number>} beneficiaryIds
 * @returns {Promise<void>}
 */
const verifyBeneficiaries = async (beneficiaryIds) => {
  await RealBeneficiary.update(
    { hasBeenVerified: true },
    {
      where: {
        id: beneficiaryIds,
      },
    }
  );
};

module.exports = {
  fetchAllBeneficiaries,
  fetchBeneficiaryById,
  createBeneficiary,
  verifyBeneficiaries,
  checkDuplicateBeneficiary,
  batchCheckDuplicates,
};

