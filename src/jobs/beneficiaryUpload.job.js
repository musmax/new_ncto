const { beneficiaryUploadQueue } = require('../config/queue');
const { parseBeneficiaryExcel } = require('../services/excelParser.service');
const { beneficiaryService } = require('../services');
const { Relief } = require('../models/relief.model');
const { RealBeneficiary } = require('../models/real_beneficiary.model');
const { User } = require('../models/user.model');
const { State } = require('../models/state.model');
const { BeneficiaryPaymentSummary } = require('../models/beneficiaryPaymentSummary.model');
const { sequelize } = require('../config/database');
const axios = require('axios');
const { unlinkSync, existsSync, createWriteStream } = require('fs');
const path = require('path');
const os = require('os');
const logger = require('../config/logger');
const crypto = require('crypto');

/** Sequelize mixin names vary (e.g. getRealInterventionBeneficiaries vs getReal_intervention_beneficiaries). */
const getReliefLinkedRealBeneficiaries = (relief, options) => {
  if (typeof relief.getRealInterventionBeneficiaries === 'function') {
    return relief.getRealInterventionBeneficiaries(options);
  }
  if (typeof relief.getReal_intervention_beneficiaries === 'function') {
    return relief.getReal_intervention_beneficiaries(options);
  }
  throw new Error('Relief model is missing RealBeneficiary getters — check association as: real_intervention_beneficiaries');
};

const addReliefLinkedRealBeneficiaries = (relief, ids, options) => {
  if (typeof relief.addRealInterventionBeneficiaries === 'function') {
    return relief.addRealInterventionBeneficiaries(ids, options);
  }
  if (typeof relief.addReal_intervention_beneficiaries === 'function') {
    return relief.addReal_intervention_beneficiaries(ids, options);
  }
  throw new Error('Relief model is missing RealBeneficiary add mixin — check association as: real_intervention_beneficiaries');
};
const { Op } = require('sequelize');
const httpStatus = require('http-status');
const ApiError = require('../utils/ApiError');
const emailService = require('../services/email.service');
const notificationService = require('../services/notification.service');

/**
 * Helper function to extract beneficiary value based on condition type
 * (Copied from relief.service.js)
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
 * Helper function to check condition based on operator
 * (Copied from relief.service.js)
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
 * Helper function to check if beneficiary matches a single condition
 * (Copied from relief.service.js)
 */
const checkBeneficiaryCondition = (beneficiary, conditionType, operator, value) => {
  const beneficiaryValue = getBeneficiaryValue(beneficiary, conditionType);
  return checkCondition(beneficiaryValue, operator, value);
};

/**
 * Generate UUID-based username and email
 */
const generateUniqueUsername = () => {
  const uuid = crypto.randomUUID().replace(/-/g, '');
  return `beneficiary_${uuid}`;
};


/**
 * Process beneficiary upload job
 * @param {Object} job - Bull job object
 */
const processBeneficiaryUpload = async (job) => {
  const {
    cloudinaryUrl,
    cloudinaryPublicId,
    mediaId,
    userId,
    reliefId,
    hasBeenVerified = false,
    fileType,
  } = job.data;

  let tempFilePath = null;
  const transaction = await sequelize.transaction();

  try {
    // Validate reliefId
    if (!reliefId) {
      throw new ApiError(httpStatus.BAD_REQUEST, 'reliefId is required');
    }

    // Update job progress
    await job.progress(0);

    // Fetch relief once
    const relief = await Relief.findByPk(reliefId, { transaction });
    if (!relief) {
      throw new ApiError(httpStatus.NOT_FOUND, `Relief with ID ${reliefId} not found`);
    }

    // Determine file extension based on mimetype
    let fileExtension = '.xlsx';
    if (fileType === 'text/csv') {
      fileExtension = '.csv';
    } else if (fileType === 'application/vnd.ms-excel') {
      fileExtension = '.xls';
    }

    // Download file from Cloudinary
    logger.info(`Job ${job.id}: Downloading file from Cloudinary: ${cloudinaryUrl}`);
    const response = await axios({
      url: cloudinaryUrl,
      method: 'GET',
      responseType: 'stream',
      timeout: 300000, // 5 minutes timeout for large files
    });

    // Save to temporary file with correct extension
    tempFilePath = path.join(os.tmpdir(), `beneficiary-upload-${job.id}-${Date.now()}${fileExtension}`);
    const writer = createWriteStream(tempFilePath);

    response.data.pipe(writer);

    await new Promise((resolve, reject) => {
      writer.on('finish', resolve);
      writer.on('error', reject);
      response.data.on('error', reject);
    });

    await job.progress(5);
    logger.info(`Job ${job.id}: File downloaded to ${tempFilePath}`);

    // Parse file (Excel or CSV)
    logger.info(`Job ${job.id}: Starting to parse file (type: ${fileType})`);
    const records = await parseBeneficiaryExcel(tempFilePath, fileType);
    await job.progress(10);

    const total = records.length;
    logger.info(`Job ${job.id}: Parsed ${total} records from file`);

    // Step 1: Check for duplicates in RealBeneficiary only (simplified - no User creation)
    logger.info(`Job ${job.id}: ==========================================`);
    logger.info(`Job ${job.id}: NEW BENEFICIARY UPLOAD PROCESSOR v2.0`);
    logger.info(`Job ${job.id}: ReliefId: ${reliefId}`);
    logger.info(`Job ${job.id}: Checking for duplicate beneficiaries...`);
    logger.info(`Job ${job.id}: ==========================================`);

    // Simplified duplicate check - only check real_beneficiaries
    const existingMap = {
      beneficiaries: new Map(), // Map: record index -> { beneficiary, type: 'beneficiary' }
    };

    // Extract all NINs and BVNs
    const allNins = records.map(r => r.nin).filter(Boolean).map(n => n.trim());
    const allBvns = records.map(r => r.bvn).filter(Boolean).map(b => b.trim());

    // Batch check by NIN/BVN in real_beneficiaries
    if (allNins.length > 0 || allBvns.length > 0) {
      const beneficiaryWhere = {
        [Op.or]: [
          ...(allNins.length > 0 ? [{ nin: { [Op.in]: allNins } }] : []),
          ...(allBvns.length > 0 ? [{ bvn: { [Op.in]: allBvns } }] : []),
        ],
      };

      const existingBeneficiaries = await RealBeneficiary.findAll({
        where: beneficiaryWhere,
        transaction,
        attributes: ['id', 'firstName', 'surname', 'otherName', 'fullName', 'nin', 'bvn'], // Only get needed fields
      });

      // Verify that the found beneficiaries actually exist by querying again with their IDs
      const foundIds = existingBeneficiaries.map(b => b.id).filter(Boolean);
      if (foundIds.length > 0) {
        const verifiedBeneficiaries = await RealBeneficiary.findAll({
          where: { id: { [Op.in]: foundIds } },
          transaction,
          attributes: ['id', 'firstName', 'surname', 'otherName', 'fullName', 'nin', 'bvn'],
        });

        logger.info(`Job ${job.id}: Found ${existingBeneficiaries.length} beneficiaries by NIN/BVN, verified ${verifiedBeneficiaries.length} actually exist`);

        // Only use verified beneficiaries
        const verifiedMap = new Map();
        verifiedBeneficiaries.forEach(b => {
          if (b.nin) verifiedMap.set(b.nin.trim(), b);
          if (b.bvn) verifiedMap.set(b.bvn.trim(), b);
        });

        // Check records against verified beneficiary map
        records.forEach((record, index) => {
          if (record.nin && verifiedMap.has(record.nin.trim())) {
            existingMap.beneficiaries.set(index, {
              beneficiary: verifiedMap.get(record.nin.trim()),
              type: 'beneficiary',
            });
          } else if (record.bvn && verifiedMap.has(record.bvn.trim())) {
            existingMap.beneficiaries.set(index, {
              beneficiary: verifiedMap.get(record.bvn.trim()),
              type: 'beneficiary',
            });
          }
        });
      } else {
        // No beneficiaries found, skip
        logger.info(`Job ${job.id}: No existing beneficiaries found by NIN/BVN`);
      }
    }

    // Check by name combination for records not found by NIN/BVN
    const nameChecks = [];
    records.forEach((record, index) => {
      if (!existingMap.beneficiaries.has(index) && record.firstName && record.surname) {
        nameChecks.push({ record, index });
      }
    });

    // Check name combinations in real_beneficiaries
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
        transaction,
        attributes: ['id', 'firstName', 'surname', 'otherName', 'fullName', 'nin', 'bvn'],
      });

      if (existingBeneficiary && existingBeneficiary.id) {
        // Verify the beneficiary actually exists by ID
        const verified = await RealBeneficiary.findByPk(existingBeneficiary.id, {
          transaction,
          attributes: ['id', 'firstName', 'surname', 'otherName', 'fullName', 'nin', 'bvn'],
        });

        if (verified) {
          existingMap.beneficiaries.set(index, {
            beneficiary: verified,
            type: 'beneficiary',
          });
        } else {
          logger.warn(`Job ${job.id}: Found beneficiary by name but ID ${existingBeneficiary.id} doesn't exist when verified`);
        }
      }
    }

    const existingBeneficiariesCount = existingMap.beneficiaries.size;
    const newRecordsCount = total - existingBeneficiariesCount;

    logger.info(
      `Job ${job.id}: Duplicate check complete - ${existingBeneficiariesCount} existing beneficiaries, ${newRecordsCount} new records`
    );

    await job.progress(15);

    // COMMENTED OUT: User creation - skipping for now, creating Beneficiary directly
    /*
    // Step 2: Create User records for new records (in batches)
    const newUsers = [];
    const newUserRecords = [];

    for (let index = 0; index < records.length; index++) {
      if (!existingMap.beneficiaries.has(index) && !existingMap.users.has(index)) {
        newUserRecords.push({ index, record: records[index] });
      }
    }

    logger.info(`Job ${job.id}: Creating ${newUserRecords.length} new User records...`);

    const CHUNK_SIZE = 200;
    for (let i = 0; i < newUserRecords.length; i += CHUNK_SIZE) {
      const chunk = newUserRecords.slice(i, i + CHUNK_SIZE);
      const usersToCreate = [];

      for (const { index, record } of chunk) {
        try {
          const username = generateUniqueUsername();
          const email = `${username}@beneficiary.local`;
          const password = 'password1'; // meets password policy

          usersToCreate.push({
            firstName: record.firstName,
            lastName: record.surname,
            username,
            email,
            password,
            phoneNumber: record.telephoneNo,
            nin: record.nin,
            bvn: record.bvn,
            dateOfBirth: record.dob,
            userType: 'user',
            isEmailVerified: false,
          });

          newUsers.push({ index, username, email });
        } catch (error) {
          logger.error(`Job ${job.id}: Error preparing user for record at index ${index}:`, error.message);
        }
      }

      // Bulk create users
      if (usersToCreate.length > 0) {
        logger.info(`Job ${job.id}: Bulk creating ${usersToCreate.length} users in chunk ${i / CHUNK_SIZE + 1}...`);
        
        const createdUsers = await User.bulkCreate(usersToCreate, {
          transaction,
          returning: true,
        });

        logger.info(`Job ${job.id}: bulkCreate returned ${createdUsers.length} users`);

        // In MySQL, bulkCreate with returning: true might not work as expected
        // So we need to query the created users to get their IDs
        if (createdUsers.length === 0 || !createdUsers[0]?.id) {
          logger.warn(`Job ${job.id}: bulkCreate didn't return user IDs, querying database...`);
          
          // Query the created users by email or username to get their IDs
          const emails = usersToCreate.map(u => u.email);
          const queriedUsers = await User.findAll({
            where: { email: { [Op.in]: emails } },
            transaction,
            order: [['createdAt', 'DESC']],
            limit: usersToCreate.length,
          });
          
          logger.info(`Job ${job.id}: Queried ${queriedUsers.length} users from database`);
          
          // Map queried users back to their record indices
          queriedUsers.forEach((user, idx) => {
            if (idx < chunk.length) {
              const { index } = chunk[idx];
              existingMap.users.set(index, {
                user,
                type: 'user',
              });
            }
          });
        } else {
          // Map created users back to their record indices (if IDs were returned)
          if (createdUsers.length > 0 && createdUsers[0]?.id) {
            createdUsers.forEach((user, idx) => {
              if (idx < chunk.length) {
                const { index } = chunk[idx];
                existingMap.users.set(index, {
                  user,
                  type: 'user',
                });
                logger.debug(`Job ${job.id}: Mapped newly created user ID ${user.id} to record index ${index}`);
              }
            });
          } else {
            // If bulkCreate didn't return IDs, query them
            logger.warn(`Job ${job.id}: bulkCreate didn't return user IDs, querying database...`);
            const emails = usersToCreate.map(u => u.email);
            const queriedUsers = await User.findAll({
              where: { email: { [Op.in]: emails } },
              transaction,
              order: [['createdAt', 'DESC']],
              limit: usersToCreate.length,
            });
            
            queriedUsers.forEach((user, idx) => {
              if (idx < chunk.length) {
                const { index } = chunk[idx];
                existingMap.users.set(index, {
                  user,
                  type: 'user',
                });
                logger.debug(`Job ${job.id}: Mapped queried user ID ${user.id} to record index ${index}`);
              }
            });
          }
        }
        
        // Verify users were actually created
        const verifyCount = await User.count({
          where: {
            email: { [Op.in]: usersToCreate.map(u => u.email) },
          },
          transaction,
        });
        logger.info(`Job ${job.id}: Verified ${verifyCount} users exist in database (expected ${usersToCreate.length})`);
      }

      const progress = 15 + Math.round((i / newUserRecords.length) * 10);
      await job.progress(progress);
    }

    logger.info(`Job ${job.id}: Created ${newUsers.length} new User records`);
    */

    // Step 2: Get states and cities associated with relief (for location filtering)
    const reliefStates = await relief.getStates({ transaction });
    const reliefCities = await relief.getCities({ transaction });

    // Build state name to ID map (for state-specific criteria)
    const stateNameToIdMap = new Map();
    const reliefStateNames = new Set();
    reliefStates.forEach((state) => {
      stateNameToIdMap.set(state.name, state.id);
      reliefStateNames.add(state.name);
    });

    // Build city names set (for location matching)
    const reliefCityNames = new Set();
    reliefCities.forEach((city) => {
      reliefCityNames.add(city.name);
    });

    await job.progress(30);

    // Step 3: Process state_criterium if provided
    let stateCriteriaMap = new Map();
    let statesWithSpecificCriteria = new Set();

    if (relief.state_criterium && relief.state_criterium.length > 0) {
      for (const stateCriterium of relief.state_criterium) {
        const { stateId, criteriums } = stateCriterium;
        statesWithSpecificCriteria.add(stateId);
        stateCriteriaMap.set(stateId, criteriums);
      }
    }

    // Step 4: Apply relief filtering (location + criteria)
    logger.info(`Job ${job.id}: Applying relief filtering logic...`);
    const matchingRecords = [];

    for (let index = 0; index < records.length; index++) {
      const record = records[index];
      const existing = existingMap.beneficiaries.get(index);

      // Skip if record doesn't exist
      if (!record) continue;

      // Check location match
      let locationMatch = false;
      if (relief.stateIndicator && (reliefStates.length > 0 || reliefCities.length > 0)) {
        // Check if record's location matches relief's associated states/cities
        if (relief.stateIndicator === 'origin') {
          const recordState = record.stateOfOrigin;
          const recordCity = record.cityOfOrigin;

          // If states are specified, record's state must match
          const stateMatch = reliefStates.length === 0 || (recordState && reliefStateNames.has(recordState));

          // If cities are specified, record's city must match
          const cityMatch = reliefCities.length === 0 || (recordCity && reliefCityNames.has(recordCity));

          locationMatch = stateMatch && cityMatch;
        } else if (relief.stateIndicator === 'residence') {
          const recordState = record.stateOfResidence;
          const recordCity = record.cityOfResidence;

          // If states are specified, record's state must match
          const stateMatch = reliefStates.length === 0 || (recordState && reliefStateNames.has(recordState));

          // If cities are specified, record's city must match
          const cityMatch = reliefCities.length === 0 || (recordCity && reliefCityNames.has(recordCity));

          locationMatch = stateMatch && cityMatch;
        }
      } else {
        // No location indicator or no states/cities, all records match location
        locationMatch = true;
      }

      if (!locationMatch) {
        continue; // Skip this record
      }

      // Check criteria match
      let criteriaMatch = true;
      const { disbursement_conditions } = relief;

      if (disbursement_conditions || relief.state_criterium) {
        // Determine which state this record belongs to (for state-specific criteria)
        let recordStateId = null;
        if (relief.stateIndicator === 'origin' && record.stateOfOrigin) {
          recordStateId = stateNameToIdMap.get(record.stateOfOrigin);
        } else if (relief.stateIndicator === 'residence' && record.stateOfResidence) {
          recordStateId = stateNameToIdMap.get(record.stateOfResidence);
        }

        // Apply criteria
        if (recordStateId && statesWithSpecificCriteria.has(recordStateId)) {
          // Use state-specific criteria
          const stateCriteriaList = stateCriteriaMap.get(recordStateId);
          if (stateCriteriaList && stateCriteriaList.length > 0) {
            criteriaMatch = stateCriteriaList.every((criteria) => {
              return checkBeneficiaryCondition(record, criteria.condition, criteria.operator, criteria.value);
            });
          }
        } else {
          // Use global disbursement_conditions
          if (disbursement_conditions && disbursement_conditions.length > 0) {
            criteriaMatch = disbursement_conditions.every((condition) => {
              return checkBeneficiaryCondition(record, condition.condition, condition.operator, condition.value);
            });
          }
        }
      }

      if (criteriaMatch) {
        matchingRecords.push({
          index,
          record,
          existing,
        });
      }
    }

    const enhancedMatchingRecords = matchingRecords;

    await job.progress(40);

    logger.info(`Job ${job.id}: ${enhancedMatchingRecords.length} records match relief criteria`);

    // Step 5: Handle matching records - create beneficiaries and link to relief
    const beneficiariesToCreate = [];
    const beneficiaryIdsToLink = [];
    const newlyCreatedRecords = []; // Track newly created beneficiaries for response
    const alreadyExistingRecords = []; // Track existing beneficiaries for response
    let matchCount = 0; // Count of newly matched beneficiaries (not previously linked)
    let existingMatchCount = 0; // Count of beneficiaries that were already linked to this relief
    const results = {
      total,
      newBeneficiariesCreated: 0,
      existingBeneficiaries: existingMap.beneficiaries.size,
      matched: 0,
      notMatched: total - enhancedMatchingRecords.length,
      linkedToRelief: 0,
      matchCount: 0,
      existingMatchCount: 0,
      errors: [],
    };

    // Get existing beneficiaries already linked to this relief
    const existingReliefBeneficiaries = await getReliefLinkedRealBeneficiaries(relief, {
      attributes: ['id'],
      transaction,
    });
    const existingReliefBeneficiaryIds = new Set(existingReliefBeneficiaries.map((b) => b.id));
    logger.info(`Job ${job.id}: Found ${existingReliefBeneficiaryIds.size} beneficiaries already linked to relief ${reliefId}`);

    for (const { index, record, existing } of enhancedMatchingRecords) {
      try {
        if (existing?.type === 'beneficiary' && existing.beneficiary) {
          // Scenario A: Existing Beneficiary + Matches - Just link to relief
          const beneficiaryId = existing.beneficiary.id;
          if (!beneficiaryId) {
            logger.warn(`Job ${job.id}: Existing beneficiary found but has no ID at index ${index}`);
            continue;
          }

          // Verify the beneficiary actually exists in database before adding to response
          const verifiedBeneficiary = await RealBeneficiary.findByPk(beneficiaryId, {
            transaction,
            attributes: ['id', 'firstName', 'surname', 'otherName', 'fullName', 'nin', 'bvn'],
          });

          if (!verifiedBeneficiary) {
            logger.warn(`Job ${job.id}: Beneficiary ID ${beneficiaryId} found in duplicate check but doesn't exist in database. Skipping.`);
            continue;
          }

          // Add to alreadyExistingRecords for response (using verified data)
          alreadyExistingRecords.push({
            id: verifiedBeneficiary.id,
            firstName: verifiedBeneficiary.firstName,
            surname: verifiedBeneficiary.surname,
            otherName: verifiedBeneficiary.otherName,
            fullName: verifiedBeneficiary.fullName,
            nin: verifiedBeneficiary.nin,
            bvn: verifiedBeneficiary.bvn,
            reason: 'Duplicate found by NIN/BVN or name combination',
          });

          // Update the existing map with verified beneficiary
          existing.beneficiary = verifiedBeneficiary;

          if (!existingReliefBeneficiaryIds.has(beneficiaryId)) {
            // Beneficiary exists but not linked to this relief - will link it
            beneficiaryIdsToLink.push(beneficiaryId);
            existingReliefBeneficiaryIds.add(beneficiaryId);
            matchCount++;
            logger.debug(`Job ${job.id}: Added existing beneficiary ID ${beneficiaryId} to link list (newly matched)`);
          } else {
            // Beneficiary already linked to this relief - skip to avoid duplicate
            existingMatchCount++;
            logger.debug(`Job ${job.id}: Beneficiary ID ${beneficiaryId} already linked to relief, skipping (existing match)`);
          }
          results.matched++;
        } else {
          // Scenario B: New record (no existing beneficiary) - Create Beneficiary directly
          // Skip User creation - create Beneficiary directly
          logger.debug(`Job ${job.id}: Creating new beneficiary for record at index ${index}`);

          // Create Beneficiary record directly (no userId for now)
          const beneficiaryFullName =
            record.fullName || [record.surname, record.firstName, record.otherName].filter((p) => !!p).join(' ');

          beneficiariesToCreate.push({
            surname: record.surname,
            firstName: record.firstName,
            otherName: record.otherName,
            fullName: beneficiaryFullName,
            address: record.address,
            dob: record.dob,
            sex: record.sex,
            relationship: record.relationship,
            nidhh: record.nidhh,
            nin: record.nin,
            bvn: record.bvn,
            telephoneNo: record.telephoneNo,
            bankName: record.bankName,
            accountName: record.accountName,
            accountNo: record.accountNo,
            stateOfOrigin: record.stateOfOrigin,
            cityOfOrigin: record.cityOfOrigin,
            stateOfResidence: record.stateOfResidence,
            cityOfResidence: record.cityOfResidence,
            userId: null, // No user for now
            hasBeenVerified: Boolean(hasBeenVerified),
          });

          results.matched++;
          matchCount++; // New beneficiary created and will be linked
        }
      } catch (error) {
        logger.error(`Job ${job.id}: Error processing matching record at index ${index}:`, error.message);
        logger.error(`Job ${job.id}: Error stack:`, error.stack);
        results.errors.push({
          index,
          error: error.message,
          nin: record.nin,
          bvn: record.bvn,
        });
      }
    }

    logger.info(`Job ${job.id}: Processed ${enhancedMatchingRecords.length} matching records. Beneficiaries to create: ${beneficiariesToCreate.length}, Beneficiaries to link: ${beneficiaryIdsToLink.length}`);

    logger.info(`Job ${job.id}: Collected ${beneficiaryIdsToLink.length} existing beneficiary IDs and ${beneficiariesToCreate.length} new beneficiaries to create`);
    logger.info(`Job ${job.id}: Summary before beneficiary creation:`);
    logger.info(`Job ${job.id}:   - Total matching records: ${enhancedMatchingRecords.length}`);
    logger.info(`Job ${job.id}:   - Existing beneficiaries to link: ${beneficiaryIdsToLink.length}`);
    logger.info(`Job ${job.id}:   - New beneficiaries to create: ${beneficiariesToCreate.length}`);
    logger.info(`Job ${job.id}:   - Beneficiaries in existingMap: ${existingMap.beneficiaries.size}`);

    // Bulk create beneficiaries
    if (beneficiariesToCreate.length > 0) {
      logger.info(`Job ${job.id}: Creating ${beneficiariesToCreate.length} RealBeneficiary records...`);

      const createdBeneficiaries = await RealBeneficiary.bulkCreate(beneficiariesToCreate, {
        transaction,
        returning: true,
      });

      logger.info(`Job ${job.id}: bulkCreate returned ${createdBeneficiaries.length} beneficiaries`);

      // In MySQL, bulkCreate with returning: true might not work as expected
      // So we need to query the created beneficiaries to get their IDs
      if (createdBeneficiaries.length === 0 || !createdBeneficiaries[0]?.id) {
        logger.warn(`Job ${job.id}: bulkCreate didn't return beneficiary IDs, querying database...`);

        // Query the created beneficiaries by NIN/BVN to get their IDs
        const nins = beneficiariesToCreate.map(b => b.nin).filter(Boolean);
        const bvns = beneficiariesToCreate.map(b => b.bvn).filter(Boolean);

        let queriedBeneficiaries = [];
        if (nins.length > 0 || bvns.length > 0) {
          const queryWhere = {
            [Op.or]: [
              ...(nins.length > 0 ? [{ nin: { [Op.in]: nins } }] : []),
              ...(bvns.length > 0 ? [{ bvn: { [Op.in]: bvns } }] : []),
            ],
          };
          queriedBeneficiaries = await RealBeneficiary.findAll({
            where: queryWhere,
            transaction,
            order: [['createdAt', 'DESC']],
            limit: beneficiariesToCreate.length,
          });
        }

        logger.info(`Job ${job.id}: Queried ${queriedBeneficiaries.length} beneficiaries from database`);

        // Add queried beneficiary IDs to link list and track for response
        queriedBeneficiaries.forEach((beneficiary) => {
          if (beneficiary && beneficiary.id) {
            beneficiaryIdsToLink.push(beneficiary.id);
            newlyCreatedRecords.push({
              id: beneficiary.id,
              firstName: beneficiary.firstName,
              surname: beneficiary.surname,
              otherName: beneficiary.otherName,
              fullName: beneficiary.fullName,
              nin: beneficiary.nin,
              bvn: beneficiary.bvn,
            });
            logger.debug(`Job ${job.id}: Added queried beneficiary ID ${beneficiary.id} to link list`);
          }
        });
      } else {
        // Add newly created beneficiary IDs to link list and track for response (if IDs were returned)
        createdBeneficiaries.forEach((beneficiary) => {
          if (beneficiary && beneficiary.id) {
            beneficiaryIdsToLink.push(beneficiary.id);
            newlyCreatedRecords.push({
              id: beneficiary.id,
              firstName: beneficiary.firstName,
              surname: beneficiary.surname,
              otherName: beneficiary.otherName,
              fullName: beneficiary.fullName,
              nin: beneficiary.nin,
              bvn: beneficiary.bvn,
            });
            logger.debug(`Job ${job.id}: Added newly created beneficiary ID ${beneficiary.id} to link list`);
          } else {
            logger.warn(`Job ${job.id}: Created beneficiary but it has no ID: ${JSON.stringify(beneficiary)}`);
          }
        });
      }

      // Verify beneficiaries were actually created
      if (beneficiariesToCreate.length > 0) {
        // Verify by NIN/BVN since we don't have userId
        const nins = beneficiariesToCreate.map(b => b.nin).filter(Boolean);
        const bvns = beneficiariesToCreate.map(b => b.bvn).filter(Boolean);

        let verifyCount = 0;
        if (nins.length > 0 || bvns.length > 0) {
          const verifyWhere = {
            [Op.or]: [
              ...(nins.length > 0 ? [{ nin: { [Op.in]: nins } }] : []),
              ...(bvns.length > 0 ? [{ bvn: { [Op.in]: bvns } }] : []),
            ],
          };
          verifyCount = await RealBeneficiary.count({
            where: verifyWhere,
            transaction,
          });
        }
        logger.info(`Job ${job.id}: Verified ${verifyCount} beneficiaries exist in database (expected ${beneficiariesToCreate.length})`);

        if (verifyCount !== beneficiariesToCreate.length) {
          logger.warn(`Job ${job.id}: WARNING - Expected ${beneficiariesToCreate.length} beneficiaries but only ${verifyCount} exist in database!`);
        }

        results.newBeneficiariesCreated = verifyCount;
      }

      await job.progress(60);
    }

    // Link all matching beneficiaries to relief
    if (beneficiaryIdsToLink.length > 0) {
      logger.info(`Job ${job.id}: Linking ${beneficiaryIdsToLink.length} beneficiaries to relief ${reliefId}...`);
      logger.info(`Job ${job.id}: Beneficiary IDs to link: ${JSON.stringify(beneficiaryIdsToLink)}`);

      // Remove duplicates
      const uniqueBeneficiaryIds = [...new Set(beneficiaryIdsToLink)];
      logger.info(`Job ${job.id}: Unique beneficiary IDs after deduplication: ${uniqueBeneficiaryIds.length}`);

      // Get count before linking
      const beneficiariesBefore = await getReliefLinkedRealBeneficiaries(relief, {
        attributes: ['id'],
        transaction,
      });
      const countBefore = beneficiariesBefore.length;
      logger.info(`Job ${job.id}: Beneficiaries linked to relief before: ${countBefore}`);

      // Link real_beneficiaries via real_intervention_beneficiaries (reliefId + realBeneficiaryId)
      await addReliefLinkedRealBeneficiaries(relief, uniqueBeneficiaryIds, { transaction });

      // Verify the relationship was created by querying again
      const beneficiariesAfter = await getReliefLinkedRealBeneficiaries(relief, {
        attributes: ['id'],
        transaction,
      });
      const countAfter = beneficiariesAfter.length;
      logger.info(`Job ${job.id}: Beneficiaries linked to relief after: ${countAfter}`);
      logger.info(`Job ${job.id}: Successfully linked ${countAfter - countBefore} new beneficiaries to relief ${reliefId}`);

      const newlyLinkedCount = countAfter - countBefore;
      if (newlyLinkedCount !== uniqueBeneficiaryIds.length) {
        logger.warn(
          `Job ${job.id}: Expected to link ${uniqueBeneficiaryIds.length} beneficiaries, but only ${newlyLinkedCount} were linked. Some may have already been linked.`
        );
        // Adjust matchCount if some were already linked
        const alreadyLinkedInBatch = uniqueBeneficiaryIds.length - newlyLinkedCount;
        matchCount = Math.max(0, matchCount - alreadyLinkedInBatch);
        existingMatchCount += alreadyLinkedInBatch;
      }

      results.linkedToRelief = newlyLinkedCount;
      results.matchCount = matchCount;
      results.existingMatchCount = existingMatchCount;

      logger.info(`Job ${job.id}: Match summary - Newly matched: ${matchCount}, Already linked: ${existingMatchCount}`);

      // Create payment summary records for newly linked beneficiaries
      if (newlyLinkedCount > 0) {
        const newlyLinkedBeneficiaryIds = beneficiariesAfter
          .map(b => b.id)
          .filter(id => !beneficiariesBefore.some(b => b.id === id));

        logger.info(`Job ${job.id}: Creating payment summaries for ${newlyLinkedBeneficiaryIds.length} newly linked beneficiaries...`);

        // Get totalExpectedPaymentCycle from relief (null for one-time, number for recurrent)
        const totalExpectedPaymentCycle = relief.numberOfPaymentCycles || null;

        // Create summary records in bulk
        const summaryRecords = newlyLinkedBeneficiaryIds.map((realBeneficiaryId) => ({
          realBeneficiaryId,
          beneficiaryId: null,
          reliefId: relief.id,
          totalExpectedPaymentCycle,
          paidPaymentCycle: 0,
          remainingExpectedPayment: totalExpectedPaymentCycle !== null ? totalExpectedPaymentCycle : null,
        }));

        // Use bulkCreate with ignoreDuplicates to handle any race conditions
        const createdSummaries = await BeneficiaryPaymentSummary.bulkCreate(summaryRecords, {
          transaction,
          ignoreDuplicates: true,
          returning: true,
        });

        logger.info(`Job ${job.id}: Created ${createdSummaries.length} payment summary records`);
      }

      await job.progress(80);
    } else {
      logger.warn(`Job ${job.id}: No beneficiaries to link to relief ${reliefId}. beneficiaryIdsToLink array is empty.`);
      logger.info(`Job ${job.id}: Summary - Matched: ${results.matched}, Beneficiaries to create: ${beneficiariesToCreate.length}, Existing beneficiaries: ${existingMap.beneficiaries.size}`);
    }

    // Commit transaction
    logger.info(`Job ${job.id}: Committing transaction...`);
    await transaction.commit();
    logger.info(`Job ${job.id}: Transaction committed successfully`);

    // Final verification after commit - query database to confirm data was saved
    const finalBeneficiaryCount = await RealBeneficiary.count();
    logger.info(`Job ${job.id}: Final verification - Total beneficiaries in database: ${finalBeneficiaryCount}`);

    // Verify relief-beneficiary relationships
    const finalReliefBeneficiaries = await getReliefLinkedRealBeneficiaries(relief, {
      attributes: ['id', 'nin', 'bvn', 'firstName', 'surname'],
    });
    logger.info(`Job ${job.id}: Final verification - Beneficiaries linked to relief ${reliefId}: ${finalReliefBeneficiaries.length}`);

    // Verify that the reported duplicates actually exist
    if (alreadyExistingRecords.length > 0) {
      const reportedIds = alreadyExistingRecords.map(r => r.id).filter(Boolean);
      const verifiedExisting = await RealBeneficiary.findAll({
        where: { id: { [Op.in]: reportedIds } },
        attributes: ['id', 'nin', 'bvn'],
      });
      logger.info(`Job ${job.id}: Final verification - Reported ${alreadyExistingRecords.length} duplicates, ${verifiedExisting.length} actually exist in database`);

      if (verifiedExisting.length !== alreadyExistingRecords.length) {
        logger.warn(`Job ${job.id}: WARNING - Some reported duplicates don't exist in database!`);
        const verifiedIds = new Set(verifiedExisting.map(b => b.id));
        const missingIds = reportedIds.filter(id => !verifiedIds.has(id));
        logger.warn(`Job ${job.id}: Missing beneficiary IDs: ${JSON.stringify(missingIds.slice(0, 10))}`);
      }
    }

    // Delete temporary file after processing
    try {
      if (tempFilePath && existsSync(tempFilePath)) {
        unlinkSync(tempFilePath);
        logger.info(`Job ${job.id}: Deleted temporary file: ${tempFilePath}`);
      }
    } catch (error) {
      logger.error(`Job ${job.id}: Error deleting temporary file:`, error.message);
    }

    await job.progress(100);

    logger.info(
      `Job ${job.id}: Completed. Total: ${total}, New Beneficiaries: ${results.newBeneficiariesCreated}, Existing: ${results.existingBeneficiaries}, Matched: ${results.matched}, Linked: ${results.linkedToRelief}`
    );

    const successful = newlyCreatedRecords.length;
    const duplicates = alreadyExistingRecords.length;
    const failed = results.errors.length;

    const payload = {
      matchCount: results.matchCount,
      existingMatchCount: results.existingMatchCount,
      newBeneficiariesCreated: results.newBeneficiariesCreated,
      existingBeneficiaries: results.existingBeneficiaries,
      matched: results.matched,
      notMatched: results.notMatched,
      linkedToRelief: results.linkedToRelief,
      total,
      successful,
      duplicates,
      failed,
      errors: results.errors.slice(0, 100),
      newlyCreated: newlyCreatedRecords,
      alreadyExisting: alreadyExistingRecords,
      source: 'real_beneficiary',
    };

    try {
      const uploader = await User.findByPk(userId);
      if (uploader) {
        const successContent = `Beneficiary upload for "${relief.title}" completed successfully. ${newlyCreatedRecords.length} new beneficiaries added.`;
        const notificationUrl = `/reliefs/${relief.id}`;
        await notificationService.sendNotification(uploader.id, successContent, notificationUrl);
        await emailService.sendTemplatedEmail(uploader.email, 'Beneficiary_Upload_Completed', {
          firstName: uploader.firstName,
          reliefTitle: relief.title,
          total: total,
          new: newlyCreatedRecords.length,
          existing: alreadyExistingRecords.length,
        });
      }
    } catch (notifError) {
      logger.error(`Job ${job.id}: Failed to send success notification:`, notifError);
    }

    return payload;
  } catch (error) {
    // Rollback transaction on error
    await transaction.rollback();

    // Clean up temp file on error
    if (tempFilePath && existsSync(tempFilePath)) {
      try {
        unlinkSync(tempFilePath);
      } catch (unlinkError) {
        logger.error(`Job ${job.id}: Error deleting temp file on error:`, unlinkError.message);
      }
    }

    logger.error(`Job ${job.id}: Error processing beneficiary upload:`, error);

    // Notify uploader about failure
    try {
      const uploader = await User.findByPk(userId);
      if (uploader && relief) {
        const failureContent = `Beneficiary upload for "${relief.title}" failed.`;
        const notificationUrl = `/reliefs/${relief.id}`;
        await notificationService.sendNotification(uploader.id, failureContent, notificationUrl);
        await emailService.sendTemplatedEmail(uploader.email, 'Beneficiary_Upload_Failed', {
          firstName: uploader.firstName,
          reliefTitle: relief.title,
          error: error.message,
        });
      }
    } catch (notifError) {
      logger.error(`Job ${job.id}: Failed to send failure notification:`, notifError);
    }

    throw error;
  }
};

// Register job processor
beneficiaryUploadQueue.process('upload-beneficiaries', 1, processBeneficiaryUpload); // Process 1 job at a time

module.exports = {
  beneficiaryUploadQueue,
  processBeneficiaryUpload,
};
