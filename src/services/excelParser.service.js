const ExcelJS = require('exceljs');
const logger = require('../config/logger');

/**
 * Parse Excel or CSV file and extract beneficiaries
 * @param {string} filePath - Path to Excel/CSV file
 * @param {string} fileType - MIME type of the file
 * @returns {Promise<Array>} Array of beneficiary objects
 */
const parseBeneficiaryExcel = async (filePath, fileType) => {
  const workbook = new ExcelJS.Workbook();
  
  // Use appropriate reader based on file type
  if (fileType === 'text/csv') {
    await workbook.csv.readFile(filePath);
  } else {
    await workbook.xlsx.readFile(filePath);
  }
  
  const worksheet = workbook.getWorksheet(1); // Get first sheet
  const beneficiaries = [];
  
  // Skip header row (row 1)
  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return; // Skip header
    
    const beneficiary = {
      surname: row.getCell(1).value?.toString()?.trim() || '',
      firstName: row.getCell(2).value?.toString()?.trim() || '',
      otherName: row.getCell(3).value?.toString()?.trim() || null,
      address: row.getCell(4).value?.toString()?.trim() || null,
      dob: null,
      sex: null,
      relationship: row.getCell(7).value?.toString()?.trim() || null,
      nidhh: row.getCell(8).value?.toString()?.trim() || null,
      nin: row.getCell(9).value?.toString()?.trim() || '',
      bvn: row.getCell(10).value?.toString()?.trim() || '',
      telephoneNo: row.getCell(11).value?.toString()?.trim() || '',
      bankName: row.getCell(12).value?.toString()?.trim() || null,
      accountName: row.getCell(13).value?.toString()?.trim() || null,
      accountNo: row.getCell(14).value?.toString()?.trim() || null,
      stateOfOrigin: row.getCell(15).value?.toString()?.trim() || null,
      cityOfOrigin: row.getCell(16).value?.toString()?.trim() || null,
      stateOfResidence: row.getCell(17).value?.toString()?.trim() || null,
      cityOfResidence: row.getCell(18).value?.toString()?.trim() || null,
      householdName: row.getCell(19).value?.toString()?.trim() || null,
      maritalStatus: null,
      householdSize: null,
      occupation: row.getCell(22).value?.toString()?.trim() || null,
      incomeLevel: null,
      religion: row.getCell(24).value?.toString()?.trim() || null,
    };
    
    // Handle date of birth
    const dobValue = row.getCell(5).value;
    if (dobValue) {
      let dobDate = null;
      if (dobValue instanceof Date) {
        dobDate = dobValue;
      } else if (typeof dobValue === 'number') {
        // Excel date serial number
        const excelEpoch = new Date(1899, 11, 30);
        dobDate = new Date(excelEpoch.getTime() + dobValue * 86400000);
      } else {
        dobDate = new Date(dobValue);
      }
      // Format as DATEONLY (YYYY-MM-DD)
      if (dobDate && !isNaN(dobDate.getTime())) {
        beneficiary.dob = dobDate.toISOString().split('T')[0];
      }
    }
    
    // Handle sex enum
    const sexValue = row.getCell(6).value?.toString()?.toLowerCase()?.trim();
    if (sexValue === 'male' || sexValue === 'female') {
      beneficiary.sex = sexValue;
    }
    
    // Handle marital status enum
    const maritalStatusValue = row.getCell(20).value?.toString()?.toLowerCase()?.trim();
    if (['single', 'married', 'widowed', 'divorced'].includes(maritalStatusValue)) {
      beneficiary.maritalStatus = maritalStatusValue;
    }
    
    // Handle household size
    const householdSizeValue = row.getCell(21).value;
    if (householdSizeValue) {
      beneficiary.householdSize = parseInt(householdSizeValue) || null;
    }
    
    // Handle income level enum
    const incomeLevelValue = row.getCell(23).value?.toString()?.toLowerCase()?.trim();
    if (['none', 'low', 'medium', 'high'].includes(incomeLevelValue)) {
      beneficiary.incomeLevel = incomeLevelValue;
    }
    
    // Generate fullName
    beneficiary.fullName = `${beneficiary.firstName} ${beneficiary.otherName || ''} ${beneficiary.surname}`.trim();
    
    // Only add if has required fields (surname, firstName, dob, telephoneNo, nin, bvn)
    if (
      beneficiary.surname &&
      beneficiary.firstName &&
      beneficiary.dob &&
      beneficiary.telephoneNo &&
      beneficiary.nin &&
      beneficiary.bvn
    ) {
      beneficiaries.push(beneficiary);
    }
  });
  
  logger.info(`Parsed ${beneficiaries.length} beneficiaries from Excel file`);
  return beneficiaries;
};

module.exports = {
  parseBeneficiaryExcel,
};

