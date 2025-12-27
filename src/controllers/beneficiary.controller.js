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
    'createdAt',
    'updatedAt',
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

module.exports = {
  fetchAllBeneficiaries,
  fetchBeneficiaryById,
  createBeneficiary,
};


