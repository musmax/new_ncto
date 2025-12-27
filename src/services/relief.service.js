const httpStatus = require('http-status');
const { Op } = require('sequelize');
const { Relief } = require('../models/relief.model');
const { ReliefQuota } = require('../models/reliefQuota.model');
const { ReliefReliefSponsor } = require('../models/reliefReliefSponsor.model');
const { sequelize } = require('../config/database');
const ApiError = require('../utils/ApiError');
const { buildWhereCondition } = require('../utils/FilterSort');
const { Beneficiary } = require('../models/beneficiary.model');

/**
 * Fetch all Reliefs
 * @param {Object} filter
 * @param {string} filter.name
 * @returns {Promise<*>}
 */
const fetchAllReliefs = async (filter, options) => {
  const { docs, pages, total } = await Relief.paginate({
    where: buildWhereCondition({ ...filter, }),
    ...options,
    order: [[options.sortBy, options.sortOrder]],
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
    throw new ApiError(httpStatus.BAD_REQUEST, 'Relief already exists');
  }
};

/**
 * Fetch a Relief by id
 * @param {number} id
 * @returns {Promise<*>}
 */
const fetchReliefById = async (id) => {
  return Relief.findByPk(id, {
    include: [
      {
        association: 'sponsors',
        through: {
          attributes: ['contributionAmount'],
        },
      },
    ],
  });
};

/**
 * Create Relief
 * @param {Object} reliefBody
 * @returns {Promise<*>}
 */
const createRelief = async (reliefBody, createdBy) => {
  const { beneficaryLocationMetrics, beneficaryIds, disbursement_conditions } = reliefBody;
  const { stateIndicator, states } = beneficaryLocationMetrics;
  let beneficiaries = [];
  let transaction;
  try {
    transaction = await sequelize.transaction();

    // check if Relief already exist (by title)
    await checkReliefByTitle(reliefBody.title);

    const relief = await Relief.create({ ...reliefBody, createdBy }, { transaction });
    relief.stateIndicator = stateIndicator;
    await relief.save({ transaction });
    // add sponsors to relief with contribution amounts
    if (reliefBody.sponsors && reliefBody.sponsors.length > 0) {
      const sponsorRows = reliefBody.sponsors.map((sponsor) => ({
        reliefId: relief.id,
        reliefSponsorId: sponsor.sponsorId,
        contributionAmount: sponsor.contributionAmount,
      }));
      await ReliefReliefSponsor.bulkCreate(sponsorRows, { transaction });
    }
    // add regions to relief
    if (reliefBody.regionIds && reliefBody.regionIds.length > 0) {
      await relief.addRegions(reliefBody.regionIds, { transaction });
    }
    // add countries to relief
    if (reliefBody.countryIds && reliefBody.countryIds.length > 0) {
      await relief.addCountries(reliefBody.countryIds, { transaction });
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
    // Step 1: Get beneficiaries based on location metrics
    let locationBasedBeneficiaryIds = [];
    if (beneficaryLocationMetrics && states && states.length > 0) {
      const whereCondition = states
        .map(({ state, cities }) => {
          if (stateIndicator === 'origin') {
            return {
              stateOfOrigin: state,
              cityOfOrigin: {
                [Op.in]: cities,
              },
            };
          }
          if (stateIndicator === 'residence') {
            return {
              stateOfResidence: state,
              cityOfResidence: {
                [Op.in]: cities,
              },
            };
          }
          return null;
        })
        .filter(Boolean);

      if (whereCondition.length > 0) {
        // Get full beneficiary objects (not just IDs) to apply conditions
        let locationBasedBeneficiaries = await Beneficiary.findAll({
          where: {
            [Op.or]: whereCondition,
          },
          transaction,
        });

        // Step 2: Apply disbursement conditions to location-based beneficiaries
        if (disbursement_conditions && disbursement_conditions.length > 0) {
          locationBasedBeneficiaries = locationBasedBeneficiaries.filter((beneficiary) => {
            return disbursement_conditions.every((condition) => {
              const { condition: conditionType, value } = condition;

              if (conditionType === 'age') {
                // Calculate age from dob
                const today = new Date();
                const birthDate = new Date(beneficiary.dob);
                let age = today.getFullYear() - birthDate.getFullYear();
                const monthDiff = today.getMonth() - birthDate.getMonth();
                if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
                  age--;
                }
                return age >= value;
              }

              if (conditionType === 'gender' || conditionType === 'sex') {
                return beneficiary.sex === value;
              }

              if (conditionType === 'incomeLevel') {
                return beneficiary.incomeLevel === value;
              }

              if (conditionType === 'maritalStatus') {
                return beneficiary.maritalStatus === value;
              }

              if (conditionType === 'religion') {
                return beneficiary.religion === value;
              }

              return true; // Unknown condition type, don't filter
            });
          });
        }

        // Map to IDs after filtering
        locationBasedBeneficiaryIds = locationBasedBeneficiaries.map((beneficiary) => beneficiary.id);
      }
    }

    // Step 3: Get directly selected beneficiaries (if any)
    let directBeneficiaryIds = [];
    if (beneficaryIds && beneficaryIds.length > 0) {
      // Optionally apply disbursement conditions to directly selected beneficiaries too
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
            const { condition: conditionType, value } = condition;

            if (conditionType === 'age') {
              const today = new Date();
              const birthDate = new Date(beneficiary.dob);
              let age = today.getFullYear() - birthDate.getFullYear();
              const monthDiff = today.getMonth() - birthDate.getMonth();
              if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
                age--;
              }
              return age >= value;
            }

            if (conditionType === 'gender' || conditionType === 'sex') {
              return beneficiary.sex === value;
            }

            if (conditionType === 'incomeLevel') {
              return beneficiary.incomeLevel === value;
            }

            if (conditionType === 'maritalStatus') {
              return beneficiary.maritalStatus === value;
            }

            if (conditionType === 'religion') {
              return beneficiary.religion === value;
            }

            return true;
          });
        });

        directBeneficiaryIds = filteredDirectBeneficiaries.map((beneficiary) => beneficiary.id);
      } else {
        // No conditions, use all directly selected beneficiaries
        directBeneficiaryIds = beneficaryIds;
      }
    }

    // Step 4: Combine location-based and directly selected beneficiaries, removing duplicates
    const allBeneficiaryIds = [...new Set([...locationBasedBeneficiaryIds, ...directBeneficiaryIds])];

    // Step 5: Add all beneficiaries to relief
    if (allBeneficiaryIds.length > 0) {
      await relief.addBeneficiaries(allBeneficiaryIds, { transaction });
    }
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

  let transaction;
  try {
    transaction = await sequelize.transaction();

    // Only check for duplicate title if it is being updated
    if (updateBody.title && updateBody.title !== relief.title) {
      await checkReliefByTitle(updateBody.title);
    }

    // Extract relationship fields from updateBody
    const {
      sponsors,
      regionIds,
      countryIds,
      reliefQuotas,
      beneficaryLocationMetrics,
      beneficaryIds,
      stateIndicator,
      ...reliefFields
    } = updateBody;

    // Update main relief fields
    Object.assign(relief, reliefFields);
    
    // Update stateIndicator if provided
    if (stateIndicator) {
      relief.stateIndicator = stateIndicator;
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
        const sponsorRows = sponsors.map((sponsor) => ({
          reliefId: relief.id,
          reliefSponsorId: sponsor.sponsorId,
          contributionAmount: sponsor.contributionAmount || 0,
        }));
        await ReliefReliefSponsor.bulkCreate(sponsorRows, { transaction });
      }
    }

    // Update regions if provided
    if (regionIds !== undefined) {
      await relief.setRegions(regionIds || [], { transaction });
    }

    // Update countries if provided
    if (countryIds !== undefined) {
      await relief.setCountries(countryIds || [], { transaction });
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
    if (beneficaryLocationMetrics !== undefined || beneficaryIds !== undefined) {
      let allBeneficiaryIds = [];

      // Get beneficiaries from location metrics if provided
      if (beneficaryLocationMetrics) {
        const { stateIndicator: locationStateIndicator, states } = beneficaryLocationMetrics;

        if (states && states.length > 0) {
          const whereCondition = states.map(({ state, cities }) => {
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
          }).filter(Boolean);

          if (whereCondition.length > 0) {
            const beneficiaries = await Beneficiary.findAll({
              where: {
                [Op.or]: whereCondition,
              },
              attributes: ['id'],
              transaction,
            });
            allBeneficiaryIds = beneficiaries.map((beneficiary) => beneficiary.id);
          }
        }
      }

      // Add direct beneficiary IDs if provided
      if (beneficaryIds && beneficaryIds.length > 0) {
        // Combine with location-based beneficiaries, removing duplicates
        allBeneficiaryIds = [...new Set([...allBeneficiaryIds, ...beneficaryIds])];
      }

      // Replace all beneficiaries with the combined list
      await relief.setBeneficiaries(allBeneficiaryIds, { transaction });
    }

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

module.exports = {
  fetchAllReliefs,
  fetchReliefById,
  createRelief,
  updateReliefById,
  deleteReliefById,
};
