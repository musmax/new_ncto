const httpStatus = require('http-status');
const { Op } = require('sequelize');
const userService = require('./user.service');
const { Relief } = require('../models/relief.model');
const { ReliefQuota } = require('../models/reliefQuota.model');
const { ReliefReliefSponsor } = require('../models/reliefReliefSponsor.model');
const { ReliefSponsor } = require('../models/reliefSponsor.model');
const { Review } = require('../models/review.model');
const { User } = require('../models/user.model');
const { Currency } = require('../models/currency.model');
const { sequelize } = require('../config/database');
const ApiError = require('../utils/ApiError');
const { buildWhereCondition } = require('../utils/FilterSort');
const { Beneficiary } = require('../models/beneficiary.model');
const { PublicConstant } = require('../models/public.model');
const { State } = require('../models/state.model');
const { City } = require('../models/city.model');
const { Region } = require('../models/region.model');
const { ReliefMember } = require('../models/reliefMember.model');
const { Role } = require('../models/role.model');
const { ReliefRole } = require('../models/reliefRole.model');
const { ReliefExpansionRate } = require('../models/relief_expansion_rate.model');
const { Organisation } = require('../models/organisation.model');
const { BeneficiaryPaymentSummary } = require('../models/beneficiaryPaymentSummary.model');
const { AuditorReview } = require('../models/auditor_review.model');
const { AccountantReview } = require('../models/accountant_review.model');
const { ReliefPaymentScheduler } = require('../models/reliefPaymentScheduler.model');
const { BeneficiaryIntervention } = require('../models/beneficiaryIntervention.model');
const { RealBeneficiary } = require('../models/real_beneficiary.model');
const { RealInterventionBeneficiary } = require('../models/realnctoInterventionBeneficiary.model');
const { applyPaymentRoundToWhere } = require('../utils/interventionPaymentCycle');



/**
 * Fetch all Relief Constants
 * @param {Object} filter
 * @param {string} filter.name
 * @returns {Promise<*>}
 */
const fetchAllReliefConstant = async (filter, options) => {
  const { docs, pages, total } = await PublicConstant.paginate({
    where: buildWhereCondition({ ...filter }, ['class']),
    ...options,
    order: [[options.sortBy, options.sortOrder]],
  });
  return {
    reliefConstants: docs,
    pagination: {
      limit: options.paginate,
      page: options.page,
      totalResults: total,
      totalPages: pages,
    },
  };
};

/**
 * Fetch all Reliefs
 * @param {Object} filter
 * @param {string} filter.name
 * @returns {Promise<*>}
 */
const fetchAllReliefs = async (filter, options) => {
  const { docs, pages, total } = await Relief.paginate({
    where: buildWhereCondition({ ...filter }),
    ...options,
    order: [[options.sortBy, options.sortOrder]],
    include: [
      {
        association: 'organisation',
        attributes: ['id', 'name'],
      },
      {
        association: 'sponsors',
        through: {
          attributes: ['contributionAmount', 'currency'],
        },
      },
      {
        association: 'relief_quotas',
        attributes: ['quota', 'stateId'],
      },
    ],
    attributes: {
      exclude: ['totalBeneficiaries'],
    },
  });
  return {
    reliefs: docs,
    pagination: {
      limit: options.paginate,
      page: options.page,
      totalResults: total,
      totalPages: pages,
    },
  };
};

/**
 * Fetch reliefs created by a specific user
 * @param {number} userId - User ID
 * @param {Object} filter - Filter options
 * @param {Object} options - Query options
 * @returns {Promise<Object>}
 */
const fetchMyReliefs = async (currentUser, filter, options) => {
  const where = {
    ...buildWhereCondition({ ...filter }),
    [Op.or]: [
      { createdBy: currentUser.id },
      ...(currentUser.organizationId
        ? [{ organizationId: currentUser.organizationId }]
        : [])
    ]
  };

  const { docs, pages, total } = await Relief.paginate({
    where,
    ...options,
    order: [[options.sortBy, options.sortOrder]],
    include: [
      {
        association: 'sponsors',
        through: {
          attributes: ['contributionAmount', 'currency'],
        },
      },
      {
        association: 'relief_quotas',
        attributes: ['quota', 'stateId'],
      },
    ],
  });

  return {
    reliefs: docs,
    pagination: {
      limit: options.paginate,
      page: options.page,
      totalResults: total,
      totalPages: pages,
    },
  };
};


/**
 * helper function to check Relief by title
 */
const checkReliefByTitle = async (title) => {
  const existingRelief = await Relief.findOne({
    where: {
      title,
    },
  });
  if (existingRelief) {
    throw new ApiError(httpStatus.BAD_REQUEST, `A relief with the title "${title}" already exists. Please choose a different title.`);
  }
};

/**
 * Fetch a Relief by id
 * @param {number} id - Relief ID
 * @param {Object} [options] - Optional query options for beneficiary filtering and pagination
 * @param {string} [options.firstName] - Filter beneficiaries by first name (partial match)
 * @param {string} [options.surname] - Filter beneficiaries by surname (partial match)
 * @param {string} [options.stateOfOrigin] - Filter by state of origin
 * @param {string} [options.stateOfResidence] - Filter by state of residence
 * @param {string} [options.cityOfResidence] - Filter by city of residence
 * @param {number} [options.page=1] - Page number for beneficiaries
 * @param {number} [options.limit=20] - Items per page for beneficiaries (max 100)
 * @returns {Promise<*>}
 */
const fetchReliefById = async (id) => {
  const relief = await Relief.findByPk(id, {
    include: [
      // {
      //   association: 'paymentApproval',
      //   include: [
      //     {
      //       association: 'requester',
      //       attributes: ['id', 'firstName', 'lastName', 'email', 'profileImage'],
      //     },
      //     {
      //       association: 'approver',
      //       attributes: ['id', 'firstName', 'lastName', 'email', 'profileImage'],
      //     },
      //     // {
      //     //   association: 'paymentSchedulers',
      //     //   include: [
      //     //     {
      //     //       association: 'schedule_by',
      //     //       attributes: ['id', 'firstName', 'lastName', 'email'],
      //     //     },
      //     //     {
      //     //       association: 'schedulerAccountantReviews',
      //     //       include: [
      //     //         {
      //     //           association: 'scheduler_reviewer_accountant',
      //     //           attributes: ['id', 'firstName', 'lastName', 'email', 'profileImage'],
      //     //         },
      //     //       ],
      //     //     },
      //     //     {
      //     //       association: 'schedulerAuditorReviews',
      //     //       include: [
      //     //         {
      //     //           association: 'scheduler_reviewer_auditor',
      //     //           attributes: ['id', 'firstName', 'lastName', 'email', 'profileImage'],
      //     //         },
      //     //       ],
      //     //     },
      //     //   ],
      //     // },
      //   ],
      // },
      {
        association: 'reviews',
        attributes: ['id', 'verdict', 'type', 'reason', 'userId', 'createdAt', 'updatedAt'],
        include: [
          {
            association: 'user',
            attributes: ['id', 'firstName', 'lastName', 'email', 'profileImage'],
          },
        ],
      },
      {
        association: 'sponsors',
        through: {
          attributes: ['contributionAmount', 'currency'],
        },
      },
      {
        association: 'modules',
      },
      {
        association: 'accessDepartments',
      },
      {
        association: 'relief_quotas',
        attributes: ['quota', 'stateId'],
      },
      // include states
      {
        association: 'states',
        attributes: ['id', 'name'],
        through: {
          attributes: [],
        },
      },
      // regions
      {
        association: 'regions',
        attributes: ['id', 'title'],
        through: {
          attributes: [],
        },
      },
      // cities
      {
        association: 'cities',
        attributes: ['id', 'name'],
        through: {
          attributes: [],
        },
      },
      // countries
      {
        association: 'countries',
        attributes: ['id', 'name'],
        through: {
          attributes: [],
        },
      },
    ],
    // attributes: {
    //   exclude: ['totalBeneficiaries'],
    // },
  });
  if (!relief) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Relief not found');
  }
  if (relief.status === 'suspended') {
    throw new ApiError(httpStatus.FORBIDDEN, `Access denied. This relief has been suspended due to: ${relief.reasonForSuspension}. For more information, please reach out to your administrator.`);
  }

  return relief;
};

/**
 * Helper function to extract beneficiary value based on condition type
 * @param {Object} beneficiary - Beneficiary object
 * @param {string} conditionType - Type of condition (age, gender, incomeLevel, etc.)
 * @returns {*} - The value to check
 */
const getBeneficiaryValue = (beneficiary, conditionType) => {
  if (conditionType === 'age') {
    // Calculate age from dob
    const today = new Date();
    const birthDate = new Date(beneficiary.dob);
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    return age;
  } else if (conditionType === 'sex') {
    return beneficiary.sex;
  } else if (conditionType === 'incomeLevel') {
    return beneficiary.incomeLevel;
  } else if (conditionType === 'maritalStatus') {
    return beneficiary.maritalStatus;
  } else if (conditionType === 'religion') {
    return beneficiary.religion;
  } else {
    return beneficiary[conditionType];
  }
};

/**
 * Helper function to check if beneficiary matches a single condition
 * @param {Object} beneficiary - Beneficiary object
 * @param {string} conditionType - Type of condition
 * @param {string} operator - Comparison operator
 * @param {*} value - Value to compare against
 * @returns {boolean} - Whether beneficiary matches the condition
 */
const checkBeneficiaryCondition = (beneficiary, conditionType, operator, value) => {
  const beneficiaryValue = getBeneficiaryValue(beneficiary, conditionType);
  return checkCondition(beneficiaryValue, operator, value);
};

/**
 * helper function to check condition based on operator
 */
const checkCondition = (beneficiaryValue, operator, value) => {
  switch (operator) {
    case '=':
      return beneficiaryValue == value;
    case '!=':
      return beneficiaryValue != value;
    case '<':
      return beneficiaryValue < value;
    case '>':
      return beneficiaryValue > value;
    case '<=':
      return beneficiaryValue <= value;
    case '>=':
      return beneficiaryValue >= value;
    case 'in':
      return Array.isArray(value) ? value.includes(beneficiaryValue) : false;
    case 'not_in':
      return Array.isArray(value) ? !value.includes(beneficiaryValue) : true;
    default:
      return true;
  }
};

/**
 * Create Relief
 * @param {Object} reliefBody
 * @returns {Promise<*>}
 */
const createRelief = async (reliefBody, user) => {
  const { beneficaryLocationMetrics, beneficaryIds, disbursement_conditions, state_criterium } = reliefBody;
  const { stateIndicator, states, regions } = beneficaryLocationMetrics || {};
  let beneficiaries = [];
  let transaction;
  try {
    transaction = await sequelize.transaction();

    // lets ensure that your organisation has atleast one member with the role of relief_manager
    // Get user's organisations
    // const userOrganisations = await user.getOrganisations({ transaction });
    // if (userOrganisations.length === 0) {
    //   throw new ApiError(httpStatus.BAD_REQUEST, 'User must belong to an organisation to create a relief');
    // }

    // // Get organisation IDs
    // const organisationIds = userOrganisations.map(org => org.id);

    // // Check if at least one organisation member has the relief_manager role
    // const reliefManagerCount = await User.count({
    //   include: [
    //     {
    //       model: Organisation,
    //       as: 'organisations',
    //       where: { id: { [Op.in]: organisationIds } },
    //       attributes: [],
    //     },
    //     {
    //       model: Role,
    //       as: 'roles',
    //       where: { name: 'relief_manager' },
    //       attributes: [],
    //       required: true,
    //     },
    //   ],
    //   transaction,
    // });

    // if (reliefManagerCount === 0) {
    //   throw new ApiError(
    //     httpStatus.FORBIDDEN,
    //     'Your organisation must have at least one member with the relief_manager role to create a relief'
    //   );
    // }

    // check if Relief already exist (by title)
    await checkReliefByTitle(reliefBody.title);

    // Validate currency exists in the database
    if (reliefBody.currency) {
      const currency = await Currency.findOne({
        where: {
          code: reliefBody.currency.toUpperCase(),
          isActive: true,
        },
      });
      if (!currency) {
        throw new ApiError(httpStatus.BAD_REQUEST, `Currency code "${reliefBody.currency}" is not valid or inactive`);
      }
    }

    // Extract stateIndicator from beneficaryLocationMetrics and include it in relief creation
    const reliefData = {
      ...reliefBody,
      stateIndicator: stateIndicator || null,
      payment_rate: reliefBody.payment_rate || 0,
      createdBy: user.id,
      organizationId: user.organizationId,
      status: 'draft', // Default status is draft
    };

    // Remove beneficaryLocationMetrics from reliefData as it's not a direct field
    delete reliefData.beneficaryLocationMetrics;
    delete reliefData.beneficaryIds;
    // delete reliefData.disbursement_conditions; // Persist conditions
    // delete reliefData.state_criterium; // Persist state criteria
    delete reliefData.sponsors;
    delete reliefData.regionIds;
    delete reliefData.stateIds;
    delete reliefData.cityIds;
    delete reliefData.countryIds;
    delete reliefData.moduleIds;
    delete reliefData.accessDepartmentIds;
    delete reliefData.reliefQuotas;

    const relief = await Relief.create(reliefData, { transaction });
    // update the relief with the organisation id
    await relief.update({ organizationId: user.organizationId ? user.organizationId : null }, { transaction });

    // Automatically add the creator as relief_manager (Global Default Role)
    const managerRole = await ReliefRole.findOne({ where: { name: 'relief_manager', reliefId: null }, transaction });
    if (managerRole) {
      await ReliefMember.create(
        {
          reliefId: relief.id,
          userId: user.id,
          reliefRoleId: managerRole.id,
        },
        { transaction }
      );
    }

    // add sponsors to relief with contribution amounts
    if (reliefBody.sponsors && reliefBody.sponsors.length > 0) {
      const sponsorRows = [];

      for (const sponsor of reliefBody.sponsors) {
        let sponsorId;

        if (sponsor.sponsorId) {
          // Use existing sponsor by ID
          const existingSponsor = await ReliefSponsor.findByPk(sponsor.sponsorId, { transaction });
          if (!existingSponsor) {
            throw new ApiError(httpStatus.BAD_REQUEST, `Sponsor with ID ${sponsor.id} does not exist`);
          }
          sponsorId = existingSponsor.id;
        } else if (sponsor.title) {
          // Find or create sponsor by title
          let existingSponsor = await ReliefSponsor.findOne({
            where: { title: sponsor.title },
            transaction,
          });

          if (!existingSponsor) {
            // Create new sponsor if it doesn't exist
            existingSponsor = await ReliefSponsor.create(
              {
                title: sponsor.title,
              },
              { transaction }
            );
          }
          sponsorId = existingSponsor.id;
        } else {
          throw new ApiError(httpStatus.BAD_REQUEST, 'Either sponsor ID or title must be provided');
        }

        sponsorRows.push({
          reliefId: relief.id,
          reliefSponsorId: sponsorId,
          contributionAmount: sponsor.contributionAmount || 0,
          currency: sponsor.currency || 'NGN',
        });
      }

      await ReliefReliefSponsor.bulkCreate(sponsorRows, { transaction });
    }
    // add regions to relief
    let extractedRegionIds = [];
    if (beneficaryLocationMetrics && regions && regions.length > 0) {
      const foundRegions = await Region.findAll({
        where: {
          title: {
            [Op.in]: regions,
          },
        },
        transaction,
      });
      extractedRegionIds = foundRegions.map(r => r.id);
    }

    const allRegionIds = [...new Set([...(reliefBody.regionIds || []), ...extractedRegionIds])];
    if (allRegionIds.length > 0) {
      await relief.addRegions(allRegionIds, { transaction });
    }
    // Extract state and city IDs from beneficaryLocationMetrics if provided
    let extractedStateIds = [];
    let extractedCityIds = [];
    if (beneficaryLocationMetrics && states && states.length > 0) {
      // Extract unique state names
      const stateNames = [...new Set(states.map((s) => s.state))];
      // Find state IDs by name
      const foundStates = await State.findAll({
        where: {
          name: {
            [Op.in]: stateNames,
          },
        },
        transaction,
      });
      extractedStateIds = foundStates.map((s) => s.id);

      // Extract all city names from all states
      const allCityNames = states.flatMap((s) => s.cities || []);
      const uniqueCityNames = [...new Set(allCityNames)];
      // Find city IDs by name
      if (uniqueCityNames.length > 0) {
        const foundCities = await City.findAll({
          where: {
            name: {
              [Op.in]: uniqueCityNames,
            },
          },
          transaction,
        });
        extractedCityIds = foundCities.map((c) => c.id);
      }
    }

    // Combine direct stateIds with extracted ones
    const allStateIds = [...new Set([...(reliefBody.stateIds || []), ...extractedStateIds])];
    if (allStateIds.length > 0) {
      await relief.addStates(allStateIds, { transaction });
    }

    // Combine direct cityIds with extracted ones
    const allCityIds = [...new Set([...(reliefBody.cityIds || []), ...extractedCityIds])];
    if (allCityIds.length > 0) {
      await relief.addCities(allCityIds, { transaction });
    }
    // add countries to relief
    if (reliefBody.countryIds && reliefBody.countryIds.length > 0) {
      await relief.addCountries(reliefBody.countryIds, { transaction });
    }
    // add modules to relief
    if (reliefBody.moduleIds && reliefBody.moduleIds.length > 0) {
      await relief.addModules(reliefBody.moduleIds, { transaction });
    }
    // add access departments to relief
    if (reliefBody.accessDepartmentIds && reliefBody.accessDepartmentIds.length > 0) {
      await relief.addAccessDepartments(reliefBody.accessDepartmentIds, { transaction });
    }
    // add quotas per state to relief
    if (reliefBody.reliefQuotas && reliefBody.reliefQuotas.length > 0) {
      const quotaRows = reliefBody.reliefQuotas.map((q) => ({
        reliefId: relief.id,
        stateId: q.stateId,
        quota: q.quota,
      }));
      await ReliefQuota.bulkCreate(quotaRows, { transaction });
    }
    // add beneficiary locations to relief
    if (reliefBody.beneficaryLocation && relief.addBeneficaryLocation) {
      await relief.addBeneficaryLocation(reliefBody.beneficaryLocation, { transaction });
    }
    // Step 1: Process state_criterium if provided
    let stateCriteriaMap = new Map(); // Map: stateId -> array of { condition, operator, value }
    let statesWithSpecificCriteria = new Set(); // Track which state IDs have specific criteria

    if (state_criterium && state_criterium.length > 0) {
      for (const stateCriterium of state_criterium) {
        const { stateId, criteriums } = stateCriterium;
        statesWithSpecificCriteria.add(stateId);
        stateCriteriaMap.set(stateId, criteriums); // Store array of criteria for this state
      }
    }

    // Step 2: Get beneficiaries based on location metrics
    // let locationBasedBeneficiaryIds = [];
    // if (beneficaryLocationMetrics && states && states.length > 0) {
    //   const whereCondition = states
    //     .map(({ state, cities }) => {
    //       if (stateIndicator === 'origin') {
    //         return {
    //           stateOfOrigin: state,
    //           cityOfOrigin: {
    //             [Op.in]: cities,
    //           },
    //         };
    //       }
    //       if (stateIndicator === 'residence') {
    //         return {
    //           stateOfResidence: state,
    //           cityOfResidence: {
    //             [Op.in]: cities,
    //           },
    //         };
    //       }
    //       return null;
    //     })
    //     .filter(Boolean);

    //   if (whereCondition.length > 0) {
    //     // Get full beneficiary objects (not just IDs) to apply conditions
    //     let locationBasedBeneficiaries = await Beneficiary.findAll({
    //       where: {
    //         [Op.or]: whereCondition,
    //       },
    //       transaction,
    //     });

    //     // Create a map: stateName -> stateId (for matching beneficiaries to state criteria)
    //     const stateNames = [...new Set(states.map((s) => s.state))];
    //     const foundStates = await State.findAll({
    //       where: {
    //         name: {
    //           [Op.in]: stateNames,
    //         },
    //       },
    //       transaction,
    //     });
    //     const stateNameToIdMap = new Map();
    //     foundStates.forEach(state => {
    //       stateNameToIdMap.set(state.name, state.id);
    //     });

    //     // Step 3: Apply criteria based on state (state_criterium or disbursement_conditions)
    //     if (state_criterium && state_criterium.length > 0) {
    //       // We have state-specific criteria - apply them per state
    //       locationBasedBeneficiaries = locationBasedBeneficiaries.filter((beneficiary) => {
    //         // Determine which state this beneficiary belongs to
    //         let beneficiaryStateId = null;

    //         if (stateIndicator === 'origin') {
    //           const stateName = beneficiary.stateOfOrigin;
    //           beneficiaryStateId = stateNameToIdMap.get(stateName);
    //         } else if (stateIndicator === 'residence') {
    //           const stateName = beneficiary.stateOfResidence;
    //           beneficiaryStateId = stateNameToIdMap.get(stateName);
    //         }

    //         // If state has specific criteria, use it; otherwise use global criteria
    //         if (beneficiaryStateId && statesWithSpecificCriteria.has(beneficiaryStateId)) {
    //           // Use state-specific criteria - check all criteria for this state
    //           const stateCriteriaList = stateCriteriaMap.get(beneficiaryStateId);
    //           if (stateCriteriaList && stateCriteriaList.length > 0) {
    //             // All criteria must pass (AND logic)
    //             return stateCriteriaList.every((criteria) => {
    //               return checkBeneficiaryCondition(
    //                 beneficiary,
    //                 criteria.condition,
    //                 criteria.operator,
    //                 criteria.value
    //               );
    //             });
    //           }
    //           // If state criteria not found, include beneficiary (shouldn't happen)
    //           return true;
    //         } else {
    //           // Use global disbursement_conditions
    //           if (disbursement_conditions && disbursement_conditions.length > 0) {
    //             return disbursement_conditions.every((condition) => {
    //               return checkBeneficiaryCondition(
    //                 beneficiary,
    //                 condition.condition,
    //                 condition.operator,
    //                 condition.value
    //               );
    //             });
    //           }
    //           // No conditions, include beneficiary
    //           return true;
    //         }
    //       });
    //     } else {
    //       // No state_criterium, use global disbursement_conditions for all
    //       if (disbursement_conditions && disbursement_conditions.length > 0) {
    //         locationBasedBeneficiaries = locationBasedBeneficiaries.filter((beneficiary) => {
    //           return disbursement_conditions.every((condition) => {
    //             return checkBeneficiaryCondition(
    //               beneficiary,
    //               condition.condition,
    //               condition.operator,
    //               condition.value
    //             );
    //           });
    //         });
    //       }
    //     }

    //     // Map to IDs after filtering
    //     locationBasedBeneficiaryIds = locationBasedBeneficiaries.map((beneficiary) => beneficiary.id);
    //   }
    // }

    // // Step 4: Get directly selected beneficiaries (if any)
    // let directBeneficiaryIds = [];
    // if (beneficaryIds && beneficaryIds.length > 0) {
    //   // For directly selected beneficiaries, we apply global disbursement_conditions only
    //   // (state_criterium doesn't apply to directly selected beneficiaries)
    //   if (disbursement_conditions && disbursement_conditions.length > 0) {
    //     const directBeneficiaries = await Beneficiary.findAll({
    //       where: {
    //         id: {
    //           [Op.in]: beneficaryIds,
    //         },
    //       },
    //       transaction,
    //     });

    //     const filteredDirectBeneficiaries = directBeneficiaries.filter((beneficiary) => {
    //       return disbursement_conditions.every((condition) => {
    //         return checkBeneficiaryCondition(
    //           beneficiary,
    //           condition.condition,
    //           condition.operator,
    //           condition.value
    //         );
    //       });
    //     });

    //     directBeneficiaryIds = filteredDirectBeneficiaries.map((beneficiary) => beneficiary.id);
    //   } else {
    //     // No conditions, but still validate that all beneficiary IDs exist
    //     const directBeneficiaries = await Beneficiary.findAll({
    //       where: {
    //         id: {
    //           [Op.in]: beneficaryIds,
    //         },
    //       },
    //       transaction,
    //     });

    //     // Only use IDs that actually exist in the database
    //     directBeneficiaryIds = directBeneficiaries.map((beneficiary) => beneficiary.id);

    //     // Check if any IDs were invalid and throw an error
    //     if (directBeneficiaries.length !== beneficaryIds.length) {
    //       const foundIds = directBeneficiaries.map((b) => b.id);
    //       const invalidIds = beneficaryIds.filter((id) => !foundIds.includes(id));
    //       throw new ApiError(httpStatus.BAD_REQUEST, `Invalid beneficiary IDs: ${invalidIds.join(', ')}`);
    //     }
    //   }
    // }

    // // Step 5: Combine location-based and directly selected beneficiaries, removing duplicates
    // const allBeneficiaryIds = [...new Set([...locationBasedBeneficiaryIds, ...directBeneficiaryIds])];

    // // Step 6: Add all beneficiaries to relief
    // if (allBeneficiaryIds.length > 0) {
    //   await relief.addBeneficiaries(allBeneficiaryIds, { transaction });
    // }
    await transaction.commit();
    return fetchReliefById(relief.id);
  } catch (error) {
    if (transaction) {
      await transaction.rollback();
    }
    throw error;
  }
};

/**
 * Update Relief by id
 * @param {number} reliefId
 * @param {Object} updateBody
 * @returns {Promise<*>}
 */
const updateReliefById = async (reliefId, updateBody) => {
  const relief = await Relief.findByPk(reliefId);
  if (!relief) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Relief not found');
  }

  // Prevent editing if relief is under review
  if (relief.status === 'under-review') {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Cannot edit relief that is under review');
  }

  let transaction;
  try {
    transaction = await sequelize.transaction();

    // Only check for duplicate title if it is being updated
    if (updateBody.title && updateBody.title !== relief.title) {
      await checkReliefByTitle(updateBody.title);
    }

    // Validate currency exists in the database if currency is being updated
    if (updateBody.currency) {
      const currency = await Currency.findOne({
        where: {
          code: updateBody.currency.toUpperCase(),
          isActive: true,
        },
      });
      if (!currency) {
        throw new ApiError(httpStatus.BAD_REQUEST, `Currency code "${updateBody.currency}" is not valid or inactive`);
      }
    }

    // Extract relationship fields from updateBody
    const {
      sponsors,
      regionIds,
      stateIds,
      cityIds,
      countryIds,
      moduleIds,
      accessDepartmentIds,
      reliefQuotas,
      beneficaryLocationMetrics,
      beneficaryIds,
      disbursement_conditions,
      state_criterium,
      stateIndicator,
      ...reliefFields
    } = updateBody;

    // Extract stateIndicator from beneficaryLocationMetrics if provided
    let extractedStateIndicator = stateIndicator;
    if (beneficaryLocationMetrics && beneficaryLocationMetrics.stateIndicator) {
      extractedStateIndicator = beneficaryLocationMetrics.stateIndicator;
    }

    // Update main relief fields
    Object.assign(relief, reliefFields);

    if (disbursement_conditions !== undefined) {
      relief.disbursement_conditions = disbursement_conditions;
    }

    // Update state_criterium if provided
    if (state_criterium !== undefined) {
      relief.state_criterium = state_criterium;
    }

    // Update stateIndicator if provided (either directly or from beneficaryLocationMetrics)
    if (extractedStateIndicator) {
      relief.stateIndicator = extractedStateIndicator;
    }

    // Set payment_rate default if not provided and not already set
    if (reliefFields.payment_rate === undefined && !relief.payment_rate) {
      relief.payment_rate = 0;
    }

    await relief.save({ transaction });

    // Update sponsors if provided
    if (sponsors !== undefined) {
      // Remove all existing sponsors
      await ReliefReliefSponsor.destroy({
        where: { reliefId: relief.id },
        transaction,
      });
      // Add new sponsors with contribution amounts
      if (sponsors.length > 0) {
        const sponsorRows = [];

        for (const sponsor of sponsors) {
          let sponsorId;

          if (sponsor.sponsorId) {
            // Use existing sponsor by ID
            const existingSponsor = await ReliefSponsor.findByPk(sponsor.sponsorId, { transaction });
            if (!existingSponsor) {
              throw new ApiError(httpStatus.BAD_REQUEST, `Sponsor with ID ${sponsor.sponsorId} does not exist`);
            }
            sponsorId = existingSponsor.id;
          } else if (sponsor.title) {
            // Find or create sponsor by title
            let existingSponsor = await ReliefSponsor.findOne({
              where: { title: sponsor.title },
              transaction,
            });

            if (!existingSponsor) {
              // Create new sponsor if it doesn't exist
              existingSponsor = await ReliefSponsor.create(
                {
                  title: sponsor.title,
                },
                { transaction }
              );
            }
            sponsorId = existingSponsor.id;
          } else {
            throw new ApiError(httpStatus.BAD_REQUEST, 'Either sponsor ID or title must be provided');
          }

          sponsorRows.push({
            reliefId: relief.id,
            reliefSponsorId: sponsorId,
            contributionAmount: sponsor.contributionAmount || 0,
            currency: sponsor.currency || 'NGN',
          });
        }

        await ReliefReliefSponsor.bulkCreate(sponsorRows, { transaction });
      }
    }

    // Update regions if provided or in beneficaryLocationMetrics
    let extractedRegionIds = [];
    if (beneficaryLocationMetrics && beneficaryLocationMetrics.regions && beneficaryLocationMetrics.regions.length > 0) {
      const foundRegions = await Region.findAll({
        where: {
          title: {
            [Op.in]: beneficaryLocationMetrics.regions,
          },
        },
        transaction,
      });
      extractedRegionIds = foundRegions.map(r => r.id);
    }

    if (regionIds !== undefined || extractedRegionIds.length > 0) {
      const idsToSet = [...new Set([...(regionIds || []), ...extractedRegionIds])];
      await relief.setRegions(idsToSet, { transaction });
    }

    // Extract state and city IDs from beneficaryLocationMetrics if provided
    let extractedStateIds = [];
    let extractedCityIds = [];
    if (beneficaryLocationMetrics && beneficaryLocationMetrics.states && beneficaryLocationMetrics.states.length > 0) {
      const { states: locationStates } = beneficaryLocationMetrics;
      // Extract unique state names
      const stateNames = [...new Set(locationStates.map((s) => s.state))];
      // Find state IDs by name
      const foundStates = await State.findAll({
        where: {
          name: {
            [Op.in]: stateNames,
          },
        },
        transaction,
      });
      extractedStateIds = foundStates.map((s) => s.id);

      // Extract all city names from all states
      const allCityNames = locationStates.flatMap((s) => s.cities || []);
      const uniqueCityNames = [...new Set(allCityNames)];
      // Find city IDs by name
      if (uniqueCityNames.length > 0) {
        const foundCities = await City.findAll({
          where: {
            name: {
              [Op.in]: uniqueCityNames,
            },
          },
          transaction,
        });
        extractedCityIds = foundCities.map((c) => c.id);
      }
    }

    // Update states: use stateIds if provided, otherwise extract from beneficaryLocationMetrics
    if (stateIds !== undefined) {
      // If stateIds is explicitly provided, use it (even if empty array)
      const combinedStateIds = extractedStateIds.length > 0 ? [...new Set([...stateIds, ...extractedStateIds])] : stateIds;
      await relief.setStates(combinedStateIds, { transaction });
    } else if (extractedStateIds.length > 0) {
      // If stateIds not provided but we extracted from beneficaryLocationMetrics, use those
      await relief.setStates(extractedStateIds, { transaction });
    }

    // Update cities: use cityIds if provided, otherwise extract from beneficaryLocationMetrics
    if (cityIds !== undefined) {
      // If cityIds is explicitly provided, use it (even if empty array)
      const combinedCityIds = extractedCityIds.length > 0 ? [...new Set([...cityIds, ...extractedCityIds])] : cityIds;
      await relief.setCities(combinedCityIds, { transaction });
    } else if (extractedCityIds.length > 0) {
      // If cityIds not provided but we extracted from beneficaryLocationMetrics, use those
      await relief.setCities(extractedCityIds, { transaction });
    }

    // Update countries if provided
    if (countryIds !== undefined) {
      await relief.setCountries(countryIds || [], { transaction });
    }

    // Update modules if provided
    if (moduleIds !== undefined) {
      await relief.setModules(moduleIds || [], { transaction });
    }

    // Update access departments if provided
    if (accessDepartmentIds !== undefined) {
      await relief.setAccessDepartments(accessDepartmentIds || [], { transaction });
    }

    // Update relief quotas if provided
    if (reliefQuotas !== undefined) {
      // Remove all existing quotas
      await ReliefQuota.destroy({
        where: { reliefId: relief.id },
        transaction,
      });
      // Add new quotas
      if (reliefQuotas.length > 0) {
        const quotaRows = reliefQuotas.map((q) => ({
          reliefId: relief.id,
          stateId: q.stateId,
          quota: q.quota,
        }));
        await ReliefQuota.bulkCreate(quotaRows, { transaction });
      }
    }

    // Update beneficiaries - handle both location metrics and direct IDs
    // COMMENTED OUT: Automatic beneficiary selection is now handled during upload
    // Beneficiaries are linked to reliefs during the upload process, not during relief update
    /*
    if (beneficaryLocationMetrics !== undefined || beneficaryIds !== undefined) {
      let allBeneficiaryIds = [];

      // Process state_criterium if provided
      let stateCriteriaMap = new Map(); // Map: stateId -> array of { condition, operator, value }
      let statesWithSpecificCriteria = new Set();

      if (state_criterium && state_criterium.length > 0) {
        for (const stateCriterium of state_criterium) {
          const { stateId, criteriums } = stateCriterium;
          statesWithSpecificCriteria.add(stateId);
          stateCriteriaMap.set(stateId, criteriums); // Store array of criteria for this state
        }
      }

      // Get beneficiaries from location metrics if provided
      if (beneficaryLocationMetrics) {
        const { stateIndicator: locationStateIndicator, states } = beneficaryLocationMetrics;

        if (states && states.length > 0) {
          const whereCondition = states
            .map(({ state, cities }) => {
              if (locationStateIndicator === 'origin') {
                return {
                  stateOfOrigin: state,
                  cityOfOrigin: {
                    [Op.in]: cities,
                  },
                };
              }
              if (locationStateIndicator === 'residence') {
                return {
                  stateOfResidence: state,
                  cityOfResidence: {
                    [Op.in]: cities,
                  },
                };
              }
            })
            .filter(Boolean);

          if (whereCondition.length > 0) {
            // Get full beneficiary objects to apply conditions
            let locationBasedBeneficiaries = await Beneficiary.findAll({
              where: {
                [Op.or]: whereCondition,
              },
              transaction,
            });

            // Create a map: stateName -> stateId (for matching beneficiaries to state criteria)
            const stateNames = [...new Set(states.map((s) => s.state))];
            const foundStates = await State.findAll({
              where: {
                name: {
                  [Op.in]: stateNames,
                },
              },
              transaction,
            });
            const stateNameToIdMap = new Map();
            foundStates.forEach(state => {
              stateNameToIdMap.set(state.name, state.id);
            });

            // Apply criteria based on state (state_criterium or disbursement_conditions)
            if (state_criterium && state_criterium.length > 0) {
              // We have state-specific criteria - apply them per state
              locationBasedBeneficiaries = locationBasedBeneficiaries.filter((beneficiary) => {
                // Determine which state this beneficiary belongs to
                let beneficiaryStateId = null;

                if (locationStateIndicator === 'origin') {
                  const stateName = beneficiary.stateOfOrigin;
                  beneficiaryStateId = stateNameToIdMap.get(stateName);
                } else if (locationStateIndicator === 'residence') {
                  const stateName = beneficiary.stateOfResidence;
                  beneficiaryStateId = stateNameToIdMap.get(stateName);
                }

                // If state has specific criteria, use it; otherwise use global criteria
                if (beneficiaryStateId && statesWithSpecificCriteria.has(beneficiaryStateId)) {
                  // Use state-specific criteria - check all criteria for this state
                  const stateCriteriaList = stateCriteriaMap.get(beneficiaryStateId);
                  if (stateCriteriaList && stateCriteriaList.length > 0) {
                    // All criteria must pass (AND logic)
                    return stateCriteriaList.every((criteria) => {
                      return checkBeneficiaryCondition(
                        beneficiary,
                        criteria.condition,
                        criteria.operator,
                        criteria.value
                      );
                    });
                  }
                  // If state criteria not found, include beneficiary (shouldn't happen)
                  return true;
                } else {
                  // Use global disbursement_conditions
                  if (disbursement_conditions && disbursement_conditions.length > 0) {
                    return disbursement_conditions.every((condition) => {
                      return checkBeneficiaryCondition(
                        beneficiary,
                        condition.condition,
                        condition.operator,
                        condition.value
                      );
                    });
                  }
                  // No conditions, include beneficiary
                  return true;
                }
              });
            } else {
              // No state_criterium, use global disbursement_conditions for all
              if (disbursement_conditions && disbursement_conditions.length > 0) {
                locationBasedBeneficiaries = locationBasedBeneficiaries.filter((beneficiary) => {
                  return disbursement_conditions.every((condition) => {
                    return checkBeneficiaryCondition(
                      beneficiary,
                      condition.condition,
                      condition.operator,
                      condition.value
                    );
                  });
                });
              }
            }

            allBeneficiaryIds = locationBasedBeneficiaries.map((beneficiary) => beneficiary.id);
          }
        }
      }

      // Add direct beneficiary IDs if provided
      if (beneficaryIds && beneficaryIds.length > 0) {
        // For directly selected beneficiaries, we apply global disbursement_conditions only
        // (state_criterium doesn't apply to directly selected beneficiaries)
        if (disbursement_conditions && disbursement_conditions.length > 0) {
          const directBeneficiaries = await Beneficiary.findAll({
            where: {
              id: {
                [Op.in]: beneficaryIds,
              },
            },
            transaction,
          });

          const filteredDirectBeneficiaries = directBeneficiaries.filter((beneficiary) => {
            return disbursement_conditions.every((condition) => {
              return checkBeneficiaryCondition(
                beneficiary,
                condition.condition,
                condition.operator,
                condition.value
              );
            });
          });

          const filteredIds = filteredDirectBeneficiaries.map((beneficiary) => beneficiary.id);
          allBeneficiaryIds = [...new Set([...allBeneficiaryIds, ...filteredIds])];
        } else {
          // No conditions, use all directly selected beneficiaries
          allBeneficiaryIds = [...new Set([...allBeneficiaryIds, ...beneficaryIds])];
        }
      }

      // Replace all beneficiaries with the combined list
      await relief.setBeneficiaries(allBeneficiaryIds, { transaction });
    }
    */

    await transaction.commit();
    return fetchReliefById(relief.id);
  } catch (error) {
    if (transaction) {
      await transaction.rollback();
    }
    throw error;
  }
};

/**
 * Delete Relief by id
 * @param {number} reliefId
 * @returns {Promise<*>}
 */
const deleteReliefById = async (reliefId) => {
  const relief = await fetchReliefById(reliefId);
  if (!relief) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Relief not found');
  }
  await relief.destroy();
  return relief;
};

/**
 * Submit Relief for review
 * @param {number} reliefId
 * @returns {Promise<*>}
 */
const submitRelief = async (reliefId) => {
  const relief = await fetchReliefById(reliefId);
  if (!relief) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Relief not found');
  }

  // Update status to pending-approval
  relief.status = 'pending-approval';
  await relief.save();

  // Send email and in-app notifications to users with review permissions
  try {
    // Find users with 'reliefs.approve' permission in the same organization
    const reviewers = await userService.getUsersByPermission('reliefs.approve', relief.organizationId);

    if (reviewers && reviewers.length > 0) {
      const emailService = require('./email.service');
      const notificationService = require('./notification.service');
      const logger = require('../config/logger');

      // Prepare notification content and URL
      const notificationContent = `A new relief intervention "${relief.title}" has been submitted and is pending your review.`;
      const notificationUrl = `/reliefs/${relief.id}`;

      // Create notifications and send emails
      const notificationPromises = reviewers.map(async (user) => {
        // Create in-app notification
        await notificationService.sendNotification(user.id, notificationContent, notificationUrl, { reliefId: relief.id });

        // Send email notification
        return emailService.sendTemplatedEmail(user.email, 'Relief_Intervention_Review', {
          firstName: user.firstName,
          reliefTitle: relief.title,
        });
      });

      // Fire and forget - don't await email/notification sending
      Promise.all(notificationPromises).catch((error) => {
        logger.error('Failed to send notifications in background:', error);
      });
    }
  } catch (notificationError) {
    // Log error but don't fail the submission
    const logger = require('../config/logger');
    logger.error('Failed to initiate notifications:', notificationError);
  }

  return fetchReliefById(reliefId);
};

/**
 * Approve or Reject Relief
 * @param {number} reliefId
 * @param {Object} reviewBody
 * @param {number} userId
 * @returns {Promise<*>}
 */
const approveRelief = async (reliefId, reviewBody, userId) => {
  const relief = await fetchReliefById(reliefId);
  if (!relief) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Relief not found');
  }

  if (relief.status !== 'pending-approval') {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Relief is not pending approval');
  }

  // 1. Verify user has the 'reliefs.approve' permission
  const reviewers = await userService.getUsersByPermission('reliefs.approve', relief.organizationId, relief.id);
  const isAuthorized = reviewers.some(r => r.id === userId);

  // if (!isAuthorized) {
  //   throw new ApiError(httpStatus.FORBIDDEN, 'User does not have permission to approve interventions. User must have reliefs.approve permission.');
  // }

  const transaction = await sequelize.transaction();
  try {
    // 2. Create review record
    await Review.create(
      {
        reliefId,
        userId,
        verdict: reviewBody.verdict,
        reason: reviewBody.reason ? reviewBody.reason : null,
      },
      { transaction }
    );

    // 3. Update relief status
    relief.status = reviewBody.verdict === 'approved' ? 'approved' : 'rejected';
    relief.is_due_for_ncto_approval = reviewBody.verdict === 'approved' ? true : false;
    await relief.save({ transaction });

    // update the organisation hasPendingReliefAwaitingNctoApproval
    await Organisation.update({ hasPendingReliefAwaitingNctoApproval: reviewBody.verdict === 'approved' ? true : false }, { where: { id: relief.organizationId }, transaction });

    await transaction.commit();

    // Notify approver and creator about approval (Background)
    if (reviewBody.verdict === 'approved') {
      try {
        const emailService = require('./email.service');
        const notificationService = require('./notification.service');
        const logger = require('../config/logger');

        const approver = await User.findByPk(userId);
        const creator = await User.findByPk(relief.createdBy);

        const notificationContent = `Great news! The relief intervention "${relief.title}" has been approved.`;
        const notificationUrl = `/reliefs/${relief.id}`;

        // Prepare promises for approver
        const notifyApprover = async () => {
          await notificationService.sendNotification(approver.id, notificationContent, notificationUrl, { reliefId: relief.id });
          await emailService.sendTemplatedEmail(approver.email, 'Intervention_Approved', {
            firstName: approver.firstName,
            reliefTitle: relief.title,
          });
        };

        // Prepare promises for creator (if different from approver)
        const notifyCreator = async () => {
          if (creator && creator.id !== approver.id) {
            await notificationService.sendNotification(creator.id, notificationContent, notificationUrl, { reliefId: relief.id });
            await emailService.sendTemplatedEmail(creator.email, 'Intervention_Approved', {
              firstName: creator.firstName,
              reliefTitle: relief.title,
            });
          }
        };

        Promise.all([notifyApprover(), notifyCreator()]).catch((error) => {
          logger.error('Failed to send intervention approval notifications in background:', error);
        });

        // 2. Notify NCTO Admins (reliefs.ncto_review permission)
        const nctoAdmins = await userService.getUsersByPermission('reliefs.ncto_review');

        if (nctoAdmins && nctoAdmins.length > 0) {
          const nctoNotificationPromises = nctoAdmins.map(async (ncto) => {
            const nctoContent = `Relief "${relief.title}" has been approved by the organization and is now pending your review.`;
            await notificationService.sendNotification(ncto.id, nctoContent, notificationUrl, { reliefId: relief.id });
            return emailService.sendTemplatedEmail(ncto.email, 'Relief_Org_Approved', {
              firstName: ncto.firstName,
              reliefTitle: relief.title,
            });
          });

          Promise.all(nctoNotificationPromises).catch((error) => {
            logger.error('Failed to send NCTO notifications in background:', error);
          });
        }
      } catch (error) {
        console.error('Error initiating intervention approval notifications:', error);
      }
    }

    return fetchReliefById(reliefId);
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
};

/**
 * Track relief interventions and identify incomplete ones
 * @param {number} userId - User ID for access control
 * @param {Object} filter - Filter options
 * @param {Object} options - Query options
 * @returns {Promise<Object>} - Tracking data with incomplete interventions
 */
const trackReliefInterventions = async (userId, filter = {}, options = {}) => {
  const today = new Date();

  // Get user with roles and department for access control
  const user = await User.findByPk(userId, {
    include: [
      {
        association: 'roles',
        include: [
          {
            association: 'permissions',
          },
        ],
      },
      {
        association: 'department',
      },
    ],
  });

  if (!user) {
    throw new ApiError(httpStatus.NOT_FOUND, 'User not found');
  }

  // Check if user is admin or has permission to view all reliefs
  const isAdmin =
    user.roles?.some((role) => role.name === 'admin') ||
    user.roles?.some((role) => role.permissions?.some((perm) => perm.name === 'relief.view_all'));

  // Build base where condition with user-specific filtering
  let whereCondition = buildWhereCondition(filter);

  // If user is not admin, filter reliefs they have access to
  if (!isAdmin) {
    // Create OR conditions for user access
    const userAccessConditions = [
      // { reviewerId: userId }, // User is assigned reviewer
      // User's department has access to this relief
      ...(user.departmentId
        ? [
          {
            '$accessDepartments.id$': user.departmentId,
          },
        ]
        : []),
      // User has submitted a review for this relief
      {
        '$reviews.userId$': userId,
      },
      // User is the creator of this relief
      {
        createdBy: userId,
      },
    ];

    if (userAccessConditions.length > 0) {
      whereCondition = {
        ...whereCondition,
        [Op.or]: userAccessConditions,
      };
    }
  }

  // Fetch all reliefs with their relationships
  const reliefs = await Relief.findAll({
    where: whereCondition,
    include: [
      {
        association: 'sponsors',
        through: {
          attributes: ['contributionAmount', 'currency'],
        },
      },
      {
        association: 'modules',
      },
      {
        association: 'accessDepartments',
      },
      {
        association: 'beneficiaries',
        attributes: ['id', 'firstName', 'surname', 'telephoneNo'],
      },
      {
        association: 'reviews',
        include: [
          {
            model: User,
            as: 'user',
            attributes: ['id', 'firstName', 'lastName', 'email'],
          },
        ],
      },
      /* {
        association: 'relief_reviewer',
        attributes: ['id', 'firstName', 'lastName', 'email'],
      }, */
    ],
    order: [[options.sortBy || 'createdAt', options.sortOrder || 'DESC']],
  });

  // Analyze each relief for completion status
  const trackingData = reliefs.map((relief) => {
    const incompleteReasons = [];
    const completionPercentage = calculateCompletionPercentage(relief);

    // Check 1: Status-based incompleteness
    if (relief.status === 'pending') {
      incompleteReasons.push('pending_submission');
    }
    if (relief.status === 'under-review') {
      incompleteReasons.push('pending_approval');
    }

    // Check 2: Missing reviewers
    /* if (!relief.reviewerId && relief.status !== 'pending') {
      incompleteReasons.push('no_reviewer_assigned');
    } */

    // Check 3: Insufficient reviews
    const approvedReviews = relief.reviews?.filter((r) => r.verdict === 'approved').length || 0;
    const rejectedReviews = relief.reviews?.filter((r) => r.verdict === 'rejected').length || 0;

    if (relief.status === 'under-review' && approvedReviews === 0 && rejectedReviews === 0) {
      incompleteReasons.push('no_reviews_completed');
    }

    // Check 4: Missing sponsors
    if (!relief.sponsors || relief.sponsors.length === 0) {
      incompleteReasons.push('no_sponsors_assigned');
    }

    // Check 5: Missing beneficiaries
    if (!relief.beneficiaries || relief.beneficiaries.length === 0) {
      incompleteReasons.push('no_beneficiaries_assigned');
    }

    // Check 6: Deadline-based incompleteness
    if (relief.endDate) {
      const endDate = new Date(relief.endDate);
      const daysUntilEnd = Math.ceil((endDate - today) / (1000 * 60 * 60 * 24));

      if (daysUntilEnd < 0) {
        incompleteReasons.push('deadline_passed');
      } else if (daysUntilEnd <= 7 && relief.status !== 'approved') {
        incompleteReasons.push('deadline_approaching');
      }
    }

    // Check 7: Missing start date for approved reliefs
    if (relief.status === 'approved' && !relief.startDate) {
      incompleteReasons.push('no_start_date_set');
    }

    // Check 8: Missing modules for approved reliefs
    if (relief.status === 'approved' && (!relief.modules || relief.modules.length === 0)) {
      incompleteReasons.push('no_modules_assigned');
    }

    // Check 9: Payment method not set for approved reliefs
    if (relief.status === 'approved' && !relief.paymentMethod) {
      incompleteReasons.push('payment_method_not_set');
    }

    const isComplete = incompleteReasons.length === 0 && relief.status === 'approved';
    const needsAttention = incompleteReasons.length > 0;

    return {
      id: relief.id,
      title: relief.title,
      status: relief.status,
      completionPercentage,
      isComplete,
      needsAttention,
      incompleteReasons,
      urgency: calculateUrgency(relief, incompleteReasons),
      metadata: {
        createdAt: relief.createdAt,
        updatedAt: relief.updatedAt,
        startDate: relief.startDate,
        endDate: relief.endDate,
        amount: relief.amount,
        paymentType: relief.paymentType,
        beneficiaryCount: relief.beneficiaries?.length || 0,
        sponsorCount: relief.sponsors?.length || 0,
        reviewCount: relief.reviews?.length || 0,
        approvedReviewCount: approvedReviews,
        rejectedReviewCount: rejectedReviews,
        // reviewer: relief.reliefs_reviewer,
        accessDepartments: relief.accessDepartments,
      },
    };
  });

  // Filter by completion status if requested
  let filteredData = trackingData;
  if (filter.isComplete !== undefined) {
    filteredData = trackingData.filter((item) => item.isComplete === (filter.isComplete === 'true'));
  }
  if (filter.needsAttention !== undefined) {
    filteredData = trackingData.filter((item) => item.needsAttention === (filter.needsAttention === 'true'));
  }

  // Apply pagination if requested
  const page = parseInt(options.page) || 1;
  const limit = parseInt(options.paginate) || 25;
  const startIndex = (page - 1) * limit;
  const endIndex = startIndex + limit;

  const paginatedData = filteredData.slice(startIndex, endIndex);

  // Calculate summary statistics
  const summary = {
    total: trackingData.length,
    complete: trackingData.filter((item) => item.isComplete).length,
    incomplete: trackingData.filter((item) => !item.isComplete).length,
    needsAttention: trackingData.filter((item) => item.needsAttention).length,
    byStatus: {
      pending: trackingData.filter((item) => item.status === 'pending').length,
      underReview: trackingData.filter((item) => item.status === 'under-review').length,
      approved: trackingData.filter((item) => item.status === 'approved').length,
    },
    byUrgency: {
      high: trackingData.filter((item) => item.urgency === 'high').length,
      medium: trackingData.filter((item) => item.urgency === 'medium').length,
      low: trackingData.filter((item) => item.urgency === 'low').length,
    },
  };

  return {
    interventions: paginatedData,
    summary,
    pagination: {
      page,
      limit,
      total: filteredData.length,
      pages: Math.ceil(filteredData.length / limit),
    },
  };
};

/**
 * Calculate completion percentage for a relief
 * @param {Object} relief - Relief object
 * @returns {number} - Completion percentage (0-100)
 */
const calculateCompletionPercentage = (relief) => {
  let score = 0;
  const maxScore = 100;

  // Basic information (20%)
  if (relief.title && relief.description) score += 10;
  if (relief.amount && relief.amount > 0) score += 10;

  // Status progression (30%)
  if (relief.status === 'pending') score += 10;
  if (relief.status === 'under-review') score += 20;
  if (relief.status === 'approved') score += 30;

  // Assignments (25%)
  // if (relief.reviewerId) score += 5;
  if (relief.sponsors && relief.sponsors.length > 0) score += 10;
  if (relief.beneficiaries && relief.beneficiaries.length > 0) score += 10;

  // Reviews (15%)
  const reviewCount = relief.reviews?.length || 0;
  if (reviewCount > 0) score += Math.min(reviewCount * 5, 15);

  // Implementation details (10%)
  if (relief.startDate && relief.endDate) score += 5;
  if (relief.paymentMethod) score += 5;

  return Math.min(score, maxScore);
};

/**
 * Calculate urgency level for a relief
 * @param {Object} relief - Relief object
 * @param {Array} incompleteReasons - Array of incomplete reasons
 * @returns {string} - Urgency level (high, medium, low)
 */
const calculateUrgency = (relief, incompleteReasons) => {
  const today = new Date();

  // High urgency indicators
  if (incompleteReasons.includes('deadline_passed')) return 'high';
  if (incompleteReasons.includes('deadline_approaching')) return 'high';
  if (relief.status === 'under-review' && incompleteReasons.includes('no_reviews_completed')) return 'high';

  // Medium urgency indicators
  if (relief.status === 'pending') return 'medium';
  // if (incompleteReasons.includes('no_reviewer_assigned')) return 'medium';
  if (incompleteReasons.includes('no_sponsors_assigned')) return 'medium';

  // Check if deadline is within 30 days
  if (relief.endDate) {
    const endDate = new Date(relief.endDate);
    const daysUntilEnd = Math.ceil((endDate - today) / (1000 * 60 * 60 * 24));
    if (daysUntilEnd <= 30 && daysUntilEnd > 7) return 'medium';
  }

  // Low urgency for everything else
  return 'low';
};

/**
 * Get user-specific incomplete interventions
 * @param {number} userId - User ID
 * @param {Object} filter - Filter options
 * @param {Object} options - Query options
 * @returns {Promise<Object>} - User's incomplete interventions
 */
/**
 * Fetch a Relief Sponsor by id with their reliefs and contribution amounts
 * @param {number} sponsorId
 * @returns {Promise<*>}
 */
const fetchReliefSponsorWithReliefs = async (sponsorId) => {
  return await ReliefSponsor.findByPk(sponsorId, {
    include: [
      {
        model: Relief,
        as: 'reliefs',
        through: {
          attributes: ['contributionAmount', 'currency', 'createdAt', 'updatedAt'], // Include contribution details
        },
        include: [
          {
            association: 'sponsors',
            through: {
              attributes: ['contributionAmount'],
            },
          },
          {
            association: 'modules',
          },
          {
            association: 'accessDepartments',
          },
        ],
      },
    ],
  });
};

/**
 * Fetch all Relief Sponsors with their reliefs and contribution amounts
 * @param {Object} filter
 * @param {Object} options
 * @returns {Promise<*>}
 */
const fetchAllReliefSponsorsWithReliefs = async (filter, options) => {
  const { docs, pages, total } = await ReliefSponsor.paginate({
    where: buildWhereCondition({ ...filter }),
    ...options,
    order: [[options.sortBy || 'createdAt', options.sortOrder || 'DESC']],
    include: [
      {
        model: Relief,
        as: 'reliefs',
        through: {
          attributes: ['contributionAmount', 'currency', 'createdAt', 'updatedAt'], // Include contribution details
        },
        include: [
          {
            association: 'sponsors',
            through: {
              attributes: ['contributionAmount'],
            },
          },
          {
            association: 'modules',
          },
          {
            association: 'accessDepartments',
          },
        ],
      },
    ],
  });

  return {
    sponsors: docs,
    pagination: {
      limit: options.paginate,
      page: options.page,
      totalResults: total,
      totalPages: pages,
    },
  };
};

const getUserIncompleteInterventions = async (userId, filter = {}, options = {}) => {
  // Get user tracking data with user-specific filtering
  const trackingData = await trackReliefInterventions(userId, filter, options);

  // Filter to only show incomplete interventions that need user's attention
  const incompleteOnly = trackingData.interventions.filter((intervention) => {
    return intervention.needsAttention;
  });

  return {
    ...trackingData,
    interventions: incompleteOnly,
    pagination: {
      ...trackingData.pagination,
      total: incompleteOnly.length,
      pages: Math.ceil(incompleteOnly.length / trackingData.pagination.limit),
    },
  };
};

/**
 * Donate to a relief (Sponsor re-donation)
 * @param {number} reliefId
 * @param {Object} donationBody
 * @returns {Promise<*>}
 */
const donateToRelief = async (reliefId, donationBody) => {
  const { sponsorId, sponsorTitle, amount, currency } = donationBody;

  const relief = await Relief.findByPk(reliefId);
  if (!relief) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Relief not found');
  }

  // Prevent donating if relief is under review (optional check)
  if (relief.status === 'under-review') {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Cannot donate to a relief that is under review');
  }

  let transaction;
  try {
    transaction = await sequelize.transaction();

    let targetSponsorId;

    if (sponsorId) {
      const existingSponsor = await ReliefSponsor.findByPk(sponsorId, { transaction });
      if (!existingSponsor) {
        throw new ApiError(httpStatus.NOT_FOUND, `Sponsor with ID ${sponsorId} does not exist`);
      }
      targetSponsorId = existingSponsor.id;
    } else if (sponsorTitle) {
      let existingSponsor = await ReliefSponsor.findOne({
        where: { title: sponsorTitle },
        transaction,
      });

      if (!existingSponsor) {
        existingSponsor = await ReliefSponsor.create({ title: sponsorTitle }, { transaction });
      }
      targetSponsorId = existingSponsor.id;
    } else {
      throw new ApiError(httpStatus.BAD_REQUEST, 'Either sponsorId or sponsorTitle must be provided');
    }

    // Check if relation already exists
    let relation = await ReliefReliefSponsor.findOne({
      where: {
        reliefId: relief.id,
        reliefSponsorId: targetSponsorId,
      },
      transaction,
    });

    if (relation) {
      // Update existing contribution
      const newAmount = Number(relation.contributionAmount) + Number(amount);
      relation.contributionAmount = newAmount;
      if (currency) {
        relation.currency = currency;
      }
      await relation.save({ transaction });
    } else {
      // Create new contribution
      relation = await ReliefReliefSponsor.create(
        {
          reliefId: relief.id,
          reliefSponsorId: targetSponsorId,
          contributionAmount: amount,
          currency: currency || 'NGN',
        },
        { transaction }
      );
    }

    await transaction.commit();

    return {
      reliefId: relief.id,
      sponsorId: targetSponsorId,
      totalContribution: relation.contributionAmount,
      currency: relation.currency,
    };
  } catch (error) {
    if (transaction) {
      await transaction.rollback();
    }
    throw error;
  }
};


const expandRelief = async (reliefId, expandBody, userId) => {
  const { payment_rate_expansion, expand_beneficiary_number } = expandBody;

  // Validate that at least one section is provided
  if (!payment_rate_expansion && !expand_beneficiary_number) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Either payment_rate_expansion or expand_beneficiary_number must be provided');
  }

  // Safely destructure expand_beneficiary_number if it exists
  const {
    totalBeneficiaries,
    expand_beneficiary_location_metrics,
    allocation_metrics
  } = expand_beneficiary_number || {};

  const transaction = await sequelize.transaction();
  try {
    // Check if relief exists (within transaction for consistency)
    const relief = await Relief.findByPk(reliefId, { transaction });
    if (!relief) {
      throw new ApiError(httpStatus.NOT_FOUND, 'Relief not found');
    }

    // Create expansion rate - only include payment_rate_expansion fields if provided
    const expansionRateData = {
      reliefId: relief.id,
      status: 'under-review',
    };

    if (payment_rate_expansion) {
      expansionRateData.newAmount = payment_rate_expansion.newAmount;
      expansionRateData.paymentMethod = payment_rate_expansion.paymentMethod;
      expansionRateData.newAmountPerBenefactor = payment_rate_expansion.newAmountPerBenefactor;
      expansionRateData.effectiveDate = payment_rate_expansion.effectiveDate;
      expansionRateData.conditions = payment_rate_expansion.conditions;
    }

    if (totalBeneficiaries) {
      expansionRateData.totalBeneficiaries = totalBeneficiaries;
    }

    const expansionRate = await ReliefExpansionRate.create(expansionRateData, { transaction });

    // Handle allocation metrics (create quotas and associate them)
    if (allocation_metrics && allocation_metrics.length > 0) {
      const quotaIds = [];
      for (const metric of allocation_metrics) {
        const foundState = await State.findOne({
          where: { name: metric.state },
          transaction
        });
        if (!foundState) {
          throw new ApiError(httpStatus.NOT_FOUND, `State with name ${metric.state} not found`);
        }

        // Create ReliefQuota for this state
        const quota = await ReliefQuota.create({
          reliefId: relief.id,
          stateId: foundState.id,
          quota: metric.numberOfBeneficiaries,
        }, { transaction });

        quotaIds.push(quota.id);
      }

      // Associate quotas with expansion rate
      if (quotaIds.length > 0) {
        await expansionRate.addQuotas(quotaIds, { transaction });
      }
    }

    // Handle states and cities from expand_beneficiary_location_metrics
    if (expand_beneficiary_location_metrics && expand_beneficiary_location_metrics.states && expand_beneficiary_location_metrics.states.length > 0) {
      const stateIds = [];
      const cityIds = [];

      for (const stateItem of expand_beneficiary_location_metrics.states) {
        // Find state by name
        const foundState = await State.findOne({
          where: { name: stateItem.state },
          transaction
        });
        if (!foundState) {
          throw new ApiError(httpStatus.NOT_FOUND, `State with name ${stateItem.state} not found`);
        }

        stateIds.push(foundState.id);

        // Find cities by name for this state
        if (stateItem.cities && stateItem.cities.length > 0) {
          const foundCities = await City.findAll({
            where: {
              name: {
                [Op.in]: stateItem.cities,
              },
            },
            transaction,
          });

          // Check if all cities were found
          const foundCityNames = foundCities.map(c => c.name);
          const missingCities = stateItem.cities.filter(name => !foundCityNames.includes(name));
          if (missingCities.length > 0) {
            throw new ApiError(httpStatus.NOT_FOUND, `Cities not found: ${missingCities.join(', ')}`);
          }

          cityIds.push(...foundCities.map(c => c.id));
        }
      }

      // Associate states with expansion rate
      if (stateIds.length > 0) {
        await expansionRate.addStates(stateIds, { transaction });
      }

      // Associate cities with expansion rate
      if (cityIds.length > 0) {
        // Remove duplicates
        const uniqueCityIds = [...new Set(cityIds)];
        await expansionRate.addCities(uniqueCityIds, { transaction });
      }
    }

    await transaction.commit();

    // Notify admins/reviewers about new expansion request (Background)
    try {
      const emailService = require('./email.service');
      const notificationService = require('./notification.service');
      const logger = require('../config/logger');

      // Find reviewers with 'reliefs.review_expansion' permission
      const reviewers = await userService.getUsersByPermission('reliefs.review_expansion', relief.organizationId, relief.id);

      const notificationContent = `A new expansion request for "${relief.title}" has been submitted and is pending your review.`;
      const notificationUrl = `/reliefs/${relief.id}`;
      const frontendUrl = 'http://localhost:3000';
      const absoluteUrl = `${frontendUrl}${notificationUrl}`;

      const notificationPromises = reviewers.map(async (reviewer) => {
        try {
          await notificationService.sendNotification(reviewer.id, notificationContent, notificationUrl, { reliefId: relief.id });
          await emailService.sendTemplatedEmail(reviewer.email, 'Expansion_Request_Submitted', {
            firstName: reviewer.firstName,
            reliefTitle: relief.title,
            approverUrl: absoluteUrl,
          });
        } catch (e) {
          console.error(`Failed to notify reviewer ${reviewer.id}:`, e);
        }
      });

      // Fire and forget
      Promise.all(notificationPromises).catch(e => console.error('Error in expansion request notifications batch:', e));
    } catch (notifyError) {
      console.error('Failed to send expansion request notifications:', notifyError);
    }

    // Return the expansion rate with associations (after commit, no transaction needed)
    return ReliefExpansionRate.findByPk(expansionRate.id, {
      include: [
        {
          association: 'states',
          attributes: ['id', 'name'],
          through: { attributes: [] },
        },
        {
          association: 'cities',
          attributes: ['id', 'name'],
          through: { attributes: [] },
        },
        {
          association: 'quotas',
          attributes: ['id', 'quota', 'stateId'],
          through: { attributes: [] },
        },
      ],
    });
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
};

/**
 * Fetch all relief expansions
 * @param {Object} filter
 * @param {Object} options
 * @returns {Promise<*>}
 */
const fetchAllReliefExpansions = async (filter, options) => {
  const { docs, pages, total } = await ReliefExpansionRate.paginate({
    where: buildWhereCondition({ ...filter }),
    ...options,
    order: [[options.sortBy || 'createdAt', options.sortOrder || 'DESC']],
    include: [
      {
        association: 'relief',
        attributes: ['id', 'title', 'status'],
      },
      {
        association: 'states',
        attributes: ['id', 'name'],
        through: { attributes: [] },
      },
      {
        association: 'cities',
        attributes: ['id', 'name'],
        through: { attributes: [] },
      },
      {
        association: 'quotas',
        attributes: ['id', 'quota', 'stateId'],
        through: { attributes: [] },
      },
    ],
    attributes: { include: ['totalBeneficiaries'] },
  });
  return {
    expansions: docs,
    pagination: {
      limit: options.paginate,
      page: options.page,
      totalResults: total,
      totalPages: pages,
    },
  };
};

/**
 * Fetch relief expansion by id
 * @param {number} id
 * @returns {Promise<*>}
 */
const fetchReliefExpansionById = async (id) => {
  return ReliefExpansionRate.findByPk(id, {
    include: [
      {
        association: 'relief',
        attributes: ['id', 'title', 'status', 'amount', 'amountPerBenefactor'],
      },
      {
        association: 'states',
        attributes: ['id', 'name'],
        through: { attributes: [] },
      },
      {
        association: 'cities',
        attributes: ['id', 'name'],
        through: { attributes: [] },
      },
      {
        association: 'quotas',
        attributes: ['id', 'quota', 'stateId'],
        through: { attributes: [] },
      },
    ],
    attributes: { include: ['totalBeneficiaries'] },
  });
};

/**
 * Review relief expansion (approve or reject)
 * @param {number} id
 * @param {string} verdict - 'accept' or 'reject'
 * @param {string} reasonForRejection - Required if verdict is 'reject'
 * @returns {Promise<*>}
 */
const reviewReliefExpansion = async (id, verdict, reasonForRejection, userId) => {
  const transaction = await sequelize.transaction();
  try {
    const expansion = await ReliefExpansionRate.findByPk(id, { transaction });
    if (!expansion) {
      throw new ApiError(httpStatus.NOT_FOUND, 'Relief expansion not found');
    }

    if (verdict === 'accept') {
      expansion.status = 'approved';
      expansion.reasonForRejection = null;
    } else if (verdict === 'reject') {
      if (!reasonForRejection || reasonForRejection.trim() === '') {
        throw new ApiError(httpStatus.BAD_REQUEST, 'Reason for rejection is required when rejecting an expansion');
      }
      expansion.status = 'rejected';
      expansion.reasonForRejection = reasonForRejection;
    } else {
      throw new ApiError(httpStatus.BAD_REQUEST, 'Verdict must be either "accept" or "reject"');
    }

    await expansion.save({ transaction });

    await transaction.commit();

    // Notify relevant parties (Background)
    try {
      const emailService = require('./email.service');
      const notificationService = require('./notification.service');
      const logger = require('../config/logger');

      const relief = await Relief.findByPk(expansion.reliefId);
      if (relief) {
        const [reliefManagerRole, organisationManagerRole] = await Promise.all([
          Role.findOne({ where: { name: 'relief_manager' } }),
          Role.findOne({ where: { name: 'organisation_manager' } }),
        ]);

        const roleIds = [];
        if (reliefManagerRole) roleIds.push(reliefManagerRole.id);
        if (organisationManagerRole) roleIds.push(organisationManagerRole.id);

        // 1. Find all managers in the organization
        const managers = await User.findAll({
          where: { organizationId: relief.organizationId },
          include: [{
            model: Role,
            as: 'roles',
            where: { id: { [Op.in]: roleIds } },
            through: { attributes: [] },
            required: true,
          }],
        });

        // 2. Find relief creator
        const creator = await User.findByPk(relief.createdBy);

        // Combine recipients and remove duplicates
        const recipientMap = new Map();
        managers.forEach(m => recipientMap.set(m.id, m));
        if (creator) recipientMap.set(creator.id, creator);
        const recipients = Array.from(recipientMap.values());

        const templateName = verdict === 'accept' ? 'Expansion_Request_Approved' : 'Expansion_Request_Rejected';
        const statusText = verdict === 'accept' ? 'approved' : 'rejected';
        const notificationContent = verdict === 'accept'
          ? `Great news! The expansion request for "${relief.title}" has been approved.`
          : `Expansion request for "${relief.title}" has been rejected. Reason: ${reasonForRejection}`;

        const frontendUrl = 'http://localhost:3000';
        const notificationUrl = `/reliefs/${relief.id}`;
        const absoluteUrl = `${frontendUrl}${notificationUrl}`;

        const notificationPromises = recipients.map(async (recipient) => {
          await notificationService.sendNotification(recipient.id, notificationContent, notificationUrl, { reliefId: relief.id });
          return emailService.sendTemplatedEmail(recipient.email, templateName, {
            firstName: recipient.firstName,
            reliefTitle: relief.title,
            reason: reasonForRejection,
            expansionUrl: absoluteUrl,
          });
        });

        Promise.all(notificationPromises).catch((err) => {
          logger.error('Failed to send expansion review notifications:', err);
        });
      }
    } catch (notifyError) {
      console.error('Error initiating expansion review notifications:', notifyError);
    }

    return fetchReliefExpansionById(id);
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
};

/**
 * Suspend a relief
 * @param {number} id
 * @param {string} reason
 * @returns {Promise<*>}
 */
const suspendRelief = async (body, currentUser) => {
  const { reason, reliefId } = body;
  const relief = await Relief.findByPk(reliefId);
  if (!relief) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Relief not found');
  }
  relief.status = 'suspended';
  relief.reasonForSuspension = reason;
  relief.suspendedBy = currentUser.id;
  await relief.save();

  // Notify Managers (Background)
  try {
    // Find managers with 'reliefs.suspend' permission
    const managers = await userService.getUsersByPermission('reliefs.suspend', relief.organizationId, relief.id);

    if (managers && managers.length > 0) {
      const emailService = require('./email.service');
      const notificationService = require('./notification.service');
      const logger = require('../config/logger');

      const notificationContent = `The relief intervention "${relief.title}" has been suspended. Reason: ${reason}`;
      const notificationUrl = `/reliefs/${relief.id}`;

      const notificationPromises = managers.map(async (manager) => {
        await notificationService.sendNotification(manager.id, notificationContent, notificationUrl, { reliefId: relief.id });
        return emailService.sendTemplatedEmail(manager.email, 'Relief_Suspended', {
          firstName: manager.firstName,
          reliefTitle: relief.title,
          reason: reason,
        });
      });

      Promise.all(notificationPromises).catch((error) => {
        logger.error('Failed to send relief suspension notifications:', error);
      });
    }
  } catch (error) {
    const logger = require('../config/logger');
    logger.error('Failed to initiate relief suspension notifications:', error);
  }
};


const addBeneficiariesToRelief = async (reliefId, beneficiaryIds) => {
  const transaction = await sequelize.transaction();
  try {
    const relief = await Relief.findByPk(reliefId, { transaction });
    if (!relief) {
      throw new ApiError(httpStatus.NOT_FOUND, 'Relief not found');
    }
    if (relief.status === 'suspended') {
      throw new ApiError(httpStatus.FORBIDDEN, `Relief is suspended: ${relief.reasonForSuspension}`);
    }

    const existingBeneficiaries = await Beneficiary.findAll({
      where: { id: { [Op.in]: beneficiaryIds } },
      attributes: ['id'],
      transaction,
    });
    if (existingBeneficiaries.length !== beneficiaryIds.length) {
      const foundIds = new Set(existingBeneficiaries.map(b => b.id));
      const invalidIds = beneficiaryIds.filter(id => !foundIds.has(id));
      throw new ApiError(httpStatus.BAD_REQUEST, `Invalid beneficiary IDs: ${invalidIds.join(', ')}`);
    }

    const currentlyLinkedBeneficiaries = await relief.getBeneficiaries({
      attributes: ['id'],
      transaction,
    });
    const currentlyLinkedIds = new Set(currentlyLinkedBeneficiaries.map(b => b.id));

    const beneficiariesToLink = beneficiaryIds.filter(id => !currentlyLinkedIds.has(id));
    const alreadyLinkedCount = beneficiaryIds.length - beneficiariesToLink.length;

    if (beneficiariesToLink.length > 0) {
      await relief.addBeneficiaries(beneficiariesToLink, { transaction });

      // Create payment summary records for newly linked beneficiaries
      const totalExpectedPaymentCycle = relief.numberOfPaymentCycles || null;

      const summaryRecords = beneficiariesToLink.map(beneficiaryId => ({
        beneficiaryId,
        reliefId: relief.id,
        totalExpectedPaymentCycle,
        paidPaymentCycle: 0,
        remainingExpectedPayment: totalExpectedPaymentCycle !== null ? totalExpectedPaymentCycle : null,
      }));

      // Use bulkCreate with ignoreDuplicates to handle any race conditions
      await BeneficiaryPaymentSummary.bulkCreate(summaryRecords, {
        transaction,
        ignoreDuplicates: true,
      });
    }

    await transaction.commit();

    return {
      totalRequested: beneficiaryIds.length,
      alreadyLinked: alreadyLinkedCount,
      newlyLinked: beneficiariesToLink.length,
      skipped: alreadyLinkedCount, // For consistency with upload job
    };
  } catch (error) {
    await transaction.rollback();
    throw error;

  }
};

const getReliefBeneficiaries = async (reliefId, filter, options) => {
  const relief = await Relief.findByPk(reliefId);
  if (!relief) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Relief not found');
  }

  // New source of truth:
  // - Beneficiary meta filters apply to RealBeneficiary
  // - Relief-specific payment/cycle filters apply to RealInterventionBeneficiary (through table)
  const beneficiaryWhere = {};
  const throughWhere = { reliefId };

  const trim = (v) => (v == null ? '' : String(v).trim());
  const like = (v) => ({ [Op.like]: `%${trim(v)}%` });

  if (filter.beneficiaryId) beneficiaryWhere.id = filter.beneficiaryId;
  if (filter.sex) beneficiaryWhere.sex = filter.sex;
  if (typeof filter.hasBeenVerified === 'boolean') beneficiaryWhere.hasBeenVerified = filter.hasBeenVerified;

  if (trim(filter.fullName)) beneficiaryWhere.fullName = like(filter.fullName);
  if (trim(filter.telephoneNo)) beneficiaryWhere.telephoneNo = like(filter.telephoneNo);
  if (trim(filter.bankName)) beneficiaryWhere.bankName = like(filter.bankName);
  if (trim(filter.accountNo)) beneficiaryWhere.accountNo = like(filter.accountNo);
  if (trim(filter.legacyId)) beneficiaryWhere.legacyId = like(filter.legacyId);
  if (trim(filter.nin)) beneficiaryWhere.nin = like(filter.nin);
  if (trim(filter.bvn)) beneficiaryWhere.bvn = like(filter.bvn);
  if (trim(filter.stateOfOrigin)) beneficiaryWhere.stateOfOrigin = like(filter.stateOfOrigin);
  if (trim(filter.cityOfOrigin)) beneficiaryWhere.cityOfOrigin = like(filter.cityOfOrigin);
  if (trim(filter.stateOfResidence)) beneficiaryWhere.stateOfResidence = like(filter.stateOfResidence);
  if (trim(filter.cityOfResidence)) beneficiaryWhere.cityOfResidence = like(filter.cityOfResidence);
  // boolean filter (do not treat false as "unset") — legacy; prefer tag
  if (typeof filter.isDueForPayment === 'boolean') beneficiaryWhere.isDueForPayment = filter.isDueForPayment;
  if (trim(filter.tag)) beneficiaryWhere.tag = trim(filter.tag);
  // Backward-compat: old API used ward/community fields from snapshot table.
  // In RealBeneficiary we store ward/community "of origin".
  if (trim(filter.ward)) beneficiaryWhere.wardOfOrigin = like(filter.ward);
  if (trim(filter.community)) beneficiaryWhere.communityOfOrigin = like(filter.community);

  if (trim(filter.q)) {
    const q = trim(filter.q);
    beneficiaryWhere[Op.or] = [
      { fullName: like(q) },
      { telephoneNo: like(q) },
      { accountNo: like(q) },
      { accountName: like(q) },
      { bankName: like(q) },
      { legacyId: like(q) },
      { nin: like(q) },
      { bvn: like(q) },
      { nidhh: like(q) },
    ];
  }

  const hasPaymentCycle =
    filter.payment_cycle !== undefined && filter.payment_cycle !== null && String(filter.payment_cycle).trim() !== '';
  if (hasPaymentCycle) {
    applyPaymentRoundToWhere(throughWhere, filter.payment_cycle);
  }

  const includeRelief = {
    model: Relief,
    as: 'real_intervention_reliefs',
    where: { id: reliefId },
    required: true,
    through: {
      where: throughWhere,
      attributes: ['paidCycle', 'total_amount_paid', 'reliefId', 'realBeneficiaryId'],
    },
  };

  const [totalBeneficiaries, totalVerified, totalAmountPaidRaw] = await Promise.all([
    RealBeneficiary.count({ where: beneficiaryWhere, include: [includeRelief], distinct: true }),
    RealBeneficiary.count({
      where: { ...beneficiaryWhere, hasBeenVerified: true },
      include: [includeRelief],
      distinct: true,
    }),
    // Sum is computed from the through table. This is scoped by relief + payment cycle filters.
    // (Beneficiary meta filters are applied in the list query below.)
    RealInterventionBeneficiary.sum('total_amount_paid', { where: throughWhere }),
  ]);
  const totalAmountPaid = totalAmountPaidRaw != null ? parseFloat(String(totalAmountPaidRaw)) : 0;
  const beneficiaryStat = {
    totalBeneficiaries,
    totalVerified,
    totalAmountPaid,
    ...(hasPaymentCycle ? { payment_cycle: Number(filter.payment_cycle) } : {}),
  };

  const fetchType = (filter.fetchType || 'partial').toLowerCase();

  const sortBy = RealBeneficiary.rawAttributes && RealBeneficiary.rawAttributes[options.sortBy] ? options.sortBy : 'id';
  const sortOrder = options.sortOrder || 'DESC';

  const query = {
    where: beneficiaryWhere,
    include: [includeRelief],
    order: [[sortBy, sortOrder]],
  };

  if (fetchType === 'full') {
    const docs = await RealBeneficiary.findAll(query);
    return {
      reliefId,
      beneficiary_stat: beneficiaryStat,
      beneficiaries: docs,
      pagination: {
        fetchType,
        limit: docs.length,
        page: 1,
        totalResults: docs.length,
        totalPages: 1,
      },
    };
  }

  const page = Math.max(1, Number.parseInt(options.page, 10) || 1);
  const paginate = Math.min(100, Math.max(1, Number.parseInt(options.paginate, 10) || 25));

  const { docs, pages, total } = await RealBeneficiary.paginate({
    ...query,
    page,
    paginate,
  });

  // sequelize-paginate `total` can be wrong with complex include/through filters (notably Op.or on through.where).
  // We already computed an accurate distinct count above using Sequelize's count().
  const totalResultsAccurate = totalBeneficiaries;
  const totalPagesAccurate = Math.max(1, Math.ceil(totalResultsAccurate / paginate));

  return {
    reliefId,
    beneficiary_stat: beneficiaryStat,
    beneficiaries: docs,
    pagination: {
      fetchType,
      limit: paginate,
      page,
      totalResults: totalResultsAccurate,
      totalPages: totalPagesAccurate,
    },
  };
};


const accountantReviewPaymentScheduler = async (schedulerId, userId, reviewBody) => {
  const { verdict, reason } = reviewBody;
  const scheduler = await ReliefPaymentScheduler.findByPk(schedulerId);
  if (!scheduler) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Scheduler not found');
  }
  if (scheduler.hasAccountantReview) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Scheduler has already been reviewed by an accountant');
  }
  scheduler.hasAccountantReview = true;
  await scheduler.save();
  const review = await AccountantReview.create({
    reliefPaymentSchedulerId: schedulerId,
    accountantId: userId,
    verdict,
    reason,
  });
  return review;
};

const auditorReviewPaymentScheduler = async (schedulerId, userId, reviewBody) => {
  const { verdict, reason } = reviewBody;
  const scheduler = await ReliefPaymentScheduler.findByPk(schedulerId);
  if (!scheduler) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Scheduler not found');
  }
  if (scheduler.hasAuditorReview) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Scheduler has already been reviewed by an auditor');
  }
  scheduler.hasAuditorReview = true;
  await scheduler.save();
  const review = await AuditorReview.create({
    reliefPaymentSchedulerId: schedulerId,
    auditorId: userId,
    verdict,
    reason,
  });
  return review;
};



module.exports = {
  fetchAllReliefs,
  fetchMyReliefs,
  fetchReliefById,
  createRelief,
  updateReliefById,
  deleteReliefById,
  submitRelief,
  trackReliefInterventions,
  getUserIncompleteInterventions,
  fetchReliefSponsorWithReliefs,
  fetchAllReliefSponsorsWithReliefs,
  fetchAllReliefConstant,
  donateToRelief,
  expandRelief,
  fetchAllReliefExpansions,
  fetchReliefExpansionById,
  reviewReliefExpansion,
  suspendRelief,
  addBeneficiariesToRelief,
  approveRelief,
  accountantReviewPaymentScheduler,
  auditorReviewPaymentScheduler,
  getReliefBeneficiaries,
};
