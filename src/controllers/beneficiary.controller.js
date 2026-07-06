const httpStatus = require('http-status');
const ApiError = require('../utils/ApiError');
const catchAsync = require('../utils/catchAsync');
const { beneficiaryService } = require('../services');
const pick = require('../utils/pick');

const fetchAllBeneficiaries = catchAsync(async (req, res) => {
  const filter = pick(req.query, [
    'firstName',
    'lastName',
    'nin',
    'bvn',
    'phoneNumber',
    'stateId',
    'cityId',
    'hasBeenVerified',
    'createdAt',
    'updatedAt',
    'stateOfOrigin',
    'cityOfOrigin',
    'stateOfResidence',
    'cityOfResidence',
    'relationship',
    'sex',
    'incomeLevel',
    'religion',
    'maritalStatus',
    'householdSize',
    'occupation',
  ]);
  const options = pick(req.query, ['page', 'paginate', 'sortBy', 'sortOrder']);
  const beneficiaries = await beneficiaryService.fetchAllBeneficiaries(filter, options);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Beneficiaries fetched successfully',
    data: beneficiaries,
  });
});

const fetchBeneficiaryById = catchAsync(async (req, res) => {
  const beneficiary = await beneficiaryService.fetchBeneficiaryById(req.params.beneficiaryId);
  if (!beneficiary) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Beneficiary not found');
  }
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Beneficiary fetched successfully',
    data: beneficiary,
  });
});

const createBeneficiary = catchAsync(async (req, res) => {
  const beneficiary = await beneficiaryService.createBeneficiary(req.body);
  res.status(httpStatus.CREATED).send({
    success: true,
    message: 'Beneficiary created successfully',
    data: beneficiary,
  });
});

const verifyBeneficiaries = catchAsync(async (req, res) => {
  let { beneficiaryIds } = req.body;
  if (!Array.isArray(beneficiaryIds)) {
    beneficiaryIds = [beneficiaryIds];
  }
  await beneficiaryService.verifyBeneficiaries(beneficiaryIds);
  res.status(httpStatus.OK).send({
    success: true,
    message: 'Beneficiaries verified successfully',
  });
});

module.exports = {
  fetchAllBeneficiaries,
  fetchBeneficiaryById,
  createBeneficiary,
  verifyBeneficiaries,
};


