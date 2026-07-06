const Joi = require('joi');

const fetchAllReliefs = {
  query: Joi.object().keys({
    title: Joi.string(),
    status: Joi.string().valid('draft', 'pending-approval', 'pending', 'under-review', 'approved'),
    paymentMethod: Joi.string().valid('cash', 'kind'),
    paymentCycle: Joi.string().valid('weekly', 'monthly', 'quarterly'),
    paymentType: Joi.string().valid('recurrent', 'one-time'),
    currency: Joi.string(),
    amountPerBenefactor: Joi.number(),
    organizationId: Joi.number().integer(),
    createdAt: Joi.date(),
    updatedAt: Joi.date(),
    page: Joi.number().min(1),
    paginate: Joi.number().min(1),
    sortBy: Joi.string().valid('createdAt', 'updatedAt', 'title', 'status').default('createdAt'),
    sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
  }),
};

const fetchMyReliefs = {
  query: Joi.object().keys({
    title: Joi.string(),
    status: Joi.string().valid('draft', 'pending-approval', 'pending', 'under-review', 'approved'),
    paymentMethod: Joi.string().valid('cash', 'kind'),
    paymentCycle: Joi.string().valid('weekly', 'monthly', 'quarterly'),
    paymentType: Joi.string().valid('recurrent', 'one-time'),
    currency: Joi.string(),
    amountPerBenefactor: Joi.number(),
    organizationId: Joi.number().integer(),
    createdAt: Joi.date(),
    updatedAt: Joi.date(),
    page: Joi.number().min(1),
    paginate: Joi.number().min(1),
    sortBy: Joi.string().valid('createdAt', 'updatedAt', 'title', 'status').default('createdAt'),
    sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
  }),
};

const fetchAllReliefConstant = {
  query: Joi.object().keys({
    class: Joi.string(),
    name: Joi.string(),
    page: Joi.number().min(1),
    paginate: Joi.number().min(1),
    sortBy: Joi.string().valid('createdAt', 'updatedAt', 'title', 'status').default('createdAt'),
    sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
  }),
};

const fetchReliefById = {
  params: Joi.object().keys({
    reliefId: Joi.number().required(),
  }),
  query: Joi.object()
    .keys({
      firstName: Joi.string().trim().allow('').optional(),
      surname: Joi.string().trim().allow('').optional(),
      stateOfOrigin: Joi.string().trim().allow('').optional(),
      stateOfResidence: Joi.string().trim().allow('').optional(),
      cityOfResidence: Joi.string().trim().allow('').optional(),
      page: Joi.number().integer().min(1).default(1),
      limit: Joi.number().integer().min(1).max(100).default(20),
    })
    .optional(),
};

const createRelief = {
  body: Joi.object().keys({
    title: Joi.string(),
    description: Joi.string(),
    status: Joi.string().valid('draft', 'pending-approval', 'pending', 'under-review', 'approved').default('draft'),
    amount: Joi.number(),
    paymentMethod: Joi.string(),
    paymentMechanism: Joi.string(),
    currency: Joi.string().length(3).uppercase().allow(null).optional(),
    amountPerBenefactor: Joi.number(),
    paymentCycle: Joi.string().valid(),
    paymentType: Joi.string().valid(),
    startDate: Joi.date().iso(),
    endDate: Joi.date().iso().min(Joi.ref('startDate')),
    // payment_rate: Joi.number().min(0).optional(),
    // reviewerId: Joi.number().required(),
    sponsors: Joi.array().items(
      Joi.object().keys({
        sponsorId: Joi.number().optional(), // Existing sponsor ID
        title: Joi.string().when('sponsorId', {
          is: Joi.number().required(),
          then: Joi.string().optional(), // Optional if ID is provided
          otherwise: Joi.string().required(), // Required if no ID provided
        }), // Sponsor title (optional if ID is provided)
        contributionAmount: Joi.number().min(0).default(0),
        currency: Joi.string().valid('NGN', 'USD', 'EUR').default('NGN'),
      })
    ),
    totalBeneficiaries: Joi.number().integer().min(1).optional(),
    beneficaryLocationMetrics: Joi.object().keys({
      regions: Joi.array().items(Joi.string()).required(),
      stateIndicator: Joi.string().valid('origin', 'residence').required(),
      states: Joi.array()
        .items(
          Joi.object().keys({
            state: Joi.string().required(),
            cities: Joi.array().items(Joi.string()).required(),
          })
        )
        .required(),
    }),
    reliefQuotas: Joi.array()
      .items(
        Joi.object().keys({
          stateId: Joi.number().required(),
          quota: Joi.number().required(),
        })
      )
      .optional(),
    moduleIds: Joi.array().items(Joi.number()).optional(),
    accessDepartmentIds: Joi.array().items(Joi.number()).optional(),
    beneficaryIds: Joi.array().items(Joi.number()),
    disbursement_conditions: Joi.array().items(
      Joi.object().keys({
        condition: Joi.string().valid('age', 'sex', 'incomeLevel', 'maritalStatus', 'religion', 'householdSize').required(),
        operator: Joi.string().valid('=', '!=', '<', '>', '<=', '>=', 'in', 'not_in').required(),
        value: Joi.alternatives().try(Joi.number(), Joi.string(), Joi.array().items(Joi.alternatives().try(Joi.number(), Joi.string()))).required(),
      })
    ),
    state_criterium: Joi.array().items(Joi.object().keys({
      stateId: Joi.number().required(),
      criteriums: Joi.array().items(Joi.object().keys({
        condition: Joi.string().valid('age', 'sex', 'incomeLevel', 'maritalStatus', 'religion', 'householdSize').required(),
        operator: Joi.string().valid('=', '!=', '<', '>', '<=', '>=', 'in', 'not_in').required(),
        value: Joi.alternatives().try(Joi.number(), Joi.string(), Joi.array().items(Joi.alternatives().try(Joi.number(), Joi.string()))).required(),
      })).min(1).required(),
    })),
    numberOfPaymentCycles: Joi.number().integer().min(1).optional(),
    regionIds: Joi.array().items(Joi.number()),

  }),
};

const updateReliefById = {
  params: Joi.object().keys({
    reliefId: Joi.number().required(),
  }),
  body: Joi.object()
    .keys({
      title: Joi.string(),
      description: Joi.string(),
      status: Joi.string().valid('draft', 'pending-approval', 'pending', 'under-review', 'approved'),
      amount: Joi.number(),
      paymentMethod: Joi.string().valid(),
      paymentMechanism: Joi.string(),
      currency: Joi.string().length(3).uppercase().allow(null).optional(),
      amountPerBenefactor: Joi.number(),
      paymentCycle: Joi.string().valid(),
      paymentType: Joi.string().valid(),
      startDate: Joi.date().iso(),
      endDate: Joi.date().iso().min(Joi.ref('startDate')),
      payment_rate: Joi.number().min(0).optional(),
      // reviewerId: Joi.number(),
      stateIndicator: Joi.string().valid('origin', 'residence'),
      sponsors: Joi.array().items(
        Joi.object().keys({
          sponsorId: Joi.number().optional(), // Existing sponsor ID
          title: Joi.string().when('sponsorId', {
            is: Joi.number().required(),
            then: Joi.string().optional(), // Optional if ID is provided
            otherwise: Joi.string().required(), // Required if no ID provided
          }), // Sponsor title (optional if ID is provided)
          contributionAmount: Joi.number().min(0).default(0),
          currency: Joi.string().valid('NGN', 'USD', 'EUR').default('NGN'),
        })
      ),
      totalBeneficiaries: Joi.number().integer().min(1).optional(),
      regionIds: Joi.array().items(Joi.number()),
      countryIds: Joi.array().items(Joi.number()),
      reliefQuotas: Joi.array().items(
        Joi.object().keys({
          stateId: Joi.number().required(),
          quota: Joi.number().required(),
        })
      ),
      moduleIds: Joi.array().items(Joi.number()),
      accessDepartmentIds: Joi.array().items(Joi.number()),
      beneficaryLocationMetrics: Joi.object().keys({
        regions: Joi.array().items(Joi.string()),
        stateIndicator: Joi.string().valid('origin', 'residence'),
        states: Joi.array().items(
          Joi.object().keys({
            state: Joi.string().required(),
            cities: Joi.array().items(Joi.string()).required(),
          })
        ),
      }),
      beneficaryIds: Joi.array().items(Joi.number()),
      disbursement_conditions: Joi.array().items(
        Joi.object().keys({
          condition: Joi.string().valid('age', 'sex', 'incomeLevel', 'maritalStatus', 'religion', 'householdSize').required(),
          operator: Joi.string().valid('=', '!=', '<', '>', '<=', '>=', 'in', 'not_in').required(),
          value: Joi.alternatives().try(Joi.number(), Joi.string(), Joi.array().items(Joi.alternatives().try(Joi.number(), Joi.string()))).required(),
        })
      ),
      state_criterium: Joi.array().items(Joi.object().keys({
        stateId: Joi.number().required(),
        criteriums: Joi.array().items(Joi.object().keys({
          condition: Joi.string().valid('age', 'sex', 'incomeLevel', 'maritalStatus', 'religion', 'householdSize').required(),
          operator: Joi.string().valid('=', '!=', '<', '>', '<=', '>=', 'in', 'not_in').required(),
          value: Joi.alternatives().try(Joi.number(), Joi.string(), Joi.array().items(Joi.alternatives().try(Joi.number(), Joi.string()))).required(),
        })).min(1).required(),
      })),
      numberOfPaymentCycles: Joi.number().integer().min(1).optional(),
    })
    .min(1),
};

const deleteReliefById = {
  params: Joi.object().keys({
    reliefId: Joi.number().required(),
  }),
};

const submitRelief = {
  params: Joi.object().keys({
    reliefId: Joi.number().required(),
  }),
};

const expandRelief = {
  params: Joi.object().keys({
    reliefId: Joi.number().required(),
  }),
  body: Joi.object().keys({
    payment_rate_expansion: Joi.object().keys({
      newAmount: Joi.number(),
      paymentMethod: Joi.string().valid('cash', 'kind'),
      newAmountPerBenefactor: Joi.number(),
      effectiveDate: Joi.date().iso(),
      conditions: Joi.array().items(
        Joi.object().keys({
          paymentArrearsToBeneficiary: Joi.boolean(),
          automaticallyAppliesToNewBeneficiaries: Joi.boolean(),
        })
      )
    }),
    expand_beneficiary_number: Joi.object().keys({
      totalBeneficiaries: Joi.number(),
      expand_beneficiary_location_metrics: Joi.object().keys({
        states: Joi.array()
          .items(
            Joi.object().keys({
              state: Joi.string().required(),
              cities: Joi.array().items(Joi.string()).required(),
            })
          )
          .required(),
      }),
      allocation_metrics: Joi.array().items(Joi.object().keys({
        state: Joi.string(),
        numberOfBeneficiaries: Joi.number(),
      })),
    }),
  }),
};


const trackReliefInterventions = {
  query: Joi.object().keys({
    title: Joi.string(),
    status: Joi.string().valid('draft', 'pending-approval', 'pending', 'under-review', 'approved'),
    paymentMethod: Joi.string().valid('cash', 'kind'),
    isComplete: Joi.string().valid('true', 'false'),
    needsAttention: Joi.string().valid('true', 'false'),
    urgency: Joi.string().valid('high', 'medium', 'low'),
    page: Joi.number().min(1).default(1),
    paginate: Joi.number().min(1).max(100).default(25),
    sortBy: Joi.string().valid('createdAt', 'updatedAt', 'title', 'status', 'urgency').default('createdAt'),
    sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
  }),
};

const getUserIncompleteInterventions = {
  query: Joi.object().keys({
    title: Joi.string(),
    status: Joi.string().valid('draft', 'pending-approval', 'pending', 'under-review', 'approved'),
    urgency: Joi.string().valid('high', 'medium', 'low'),
    page: Joi.number().min(1).default(1),
    paginate: Joi.number().min(1).max(100).default(25),
    sortBy: Joi.string().valid('createdAt', 'updatedAt', 'title', 'status', 'urgency').default('createdAt'),
    sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
  }),
};

const getReliefDashboard = {
  params: Joi.object().keys({
    reliefId: Joi.number().integer().required(),
  }),
};

const donateToRelief = {
  params: Joi.object().keys({
    reliefId: Joi.number().required(),
  }),
  body: Joi.object().keys({
    sponsorId: Joi.number().optional(),
    sponsorTitle: Joi.string().when('sponsorId', {
      is: Joi.number().required(),
      then: Joi.string().optional(),
      otherwise: Joi.string().required(),
    }),
    amount: Joi.number().min(0).required(),
    currency: Joi.string().length(3).uppercase().default('NGN'),
  }),
};

const addMemberToRelief = {
  params: Joi.object().keys({
    reliefId: Joi.number().required(),
  }),
  body: Joi.object().keys({
    userId: Joi.number().required(),
    reliefRoleId: Joi.number().required(),
  }),
};

const updateMemberRole = {
  params: Joi.object().keys({
    reliefId: Joi.number().required(),
    userId: Joi.number().required(),
  }),
  body: Joi.object().keys({
    reliefRoleId: Joi.number().required(),
  }),
};

const removeMemberFromRelief = {
  params: Joi.object().keys({
    reliefId: Joi.number().required(),
    userId: Joi.number().required(),
  }),
};

const getReliefMembers = {
  params: Joi.object().keys({
    reliefId: Joi.number().required(),
  }),
};

const getReliefSettings = {
  params: Joi.object().keys({
    reliefId: Joi.number().required(),
  }),
};

const updateReliefSettings = {
  params: Joi.object().keys({
    reliefId: Joi.number().required(),
  }),
  body: Joi.object().min(1).required(), // Expecting an object with key-value pairs
};

const fetchAllReliefExpansions = {
  query: Joi.object().keys({
    status: Joi.string().valid('draft', 'pending-approval', 'pending', 'under-review', 'approved', 'rejected'),
    reliefId: Joi.number(),
    page: Joi.number().integer().min(1),
    paginate: Joi.number().integer().min(1),
    sortBy: Joi.string(),
    sortOrder: Joi.string().valid('ASC', 'DESC'),
  }),
};

const fetchReliefExpansionById = {
  params: Joi.object().keys({
    expansionId: Joi.number().required(),
  }),
};

const reviewReliefExpansion = {
  params: Joi.object().keys({
    expansionId: Joi.number().required(),
  }),
  body: Joi.object().keys({
    verdict: Joi.string().valid('accept', 'reject').required(),
    reasonForRejection: Joi.string().when('verdict', {
      is: 'reject',
      then: Joi.string().required().min(1).messages({
        'any.required': 'Reason for rejection is required when verdict is reject',
        'string.min': 'Reason for rejection cannot be empty',
      }),
      otherwise: Joi.string().allow(null, ''),
    }),
  }),
};

const approveRelief = {
  params: Joi.object().keys({
    reliefId: Joi.number().required(),
  }),
  body: Joi.object().keys({
    verdict: Joi.string().valid('approved', 'rejected').required(),
    reason: Joi.string().when('verdict', {
      is: 'rejected',
      then: Joi.string().required(),
      otherwise: Joi.string().optional(),
    }),
  }),
};

const suspendRelief = {
  body: Joi.object().keys({
    reason: Joi.string().required(),
    reliefId: Joi.number().required(),
  }),
};

const requestPaymentApproval = {
  params: Joi.object().keys({
    reliefId: Joi.number().required(),
  }),
  body: Joi.object().keys({
    stateId: Joi.number().integer().required(),
    payment_cycle: Joi.number().integer().min(1).required(),
    fetchType: Joi.string().valid('partial', 'full').default('partial'),
    selectedBeneficiaries: Joi.when('fetchType', {
      is: 'partial',
      then: Joi.array().items(Joi.number().integer()).min(1).required(),
      otherwise: Joi.array().items(Joi.number().integer()).min(1).optional(),
    }),
    date_of_request: Joi.date().iso().optional(),
    reason: Joi.string(),
    payment_authorization_type: Joi.string().valid('manual', 'automated').optional(),
    documentation: Joi.array().items(
      Joi.object().keys({
        title: Joi.string(),
        description: Joi.string(),
        url: Joi.string(),
      })
    ),
    isDueForPayment: Joi.boolean(),
    tag: Joi.string().trim().max(128),
    beneficiaryFilter: Joi.object().keys({
      stateOfResidence: Joi.string().trim().allow(''),
      cityOfResidence: Joi.string().trim().allow(''),
      ward: Joi.string().trim().allow(''),
      community: Joi.string().trim().allow(''),
      register: Joi.string().trim().allow(''),
      legacyId: Joi.string().trim().allow(''),
      accountNo: Joi.string().trim().allow(''),
      bankName: Joi.string().trim().allow(''),
      telephoneNo: Joi.string().trim().allow(''),
      fullName: Joi.string().trim().allow(''),
      nin: Joi.string().trim().allow(''),
      bvn: Joi.string().trim().allow(''),
      stateOfOrigin: Joi.string().trim().allow(''),
      sex: Joi.string().valid('male', 'female'),
      hasBeenVerified: Joi.boolean(),
      isDueForPayment: Joi.boolean(),
    }),
  }),
};

const approvePaymentApproval = {
  params: Joi.object().keys({
    reliefId: Joi.number().required(),
  }),
  body: Joi.object().keys({
    paymentApprovalId: Joi.number().integer().required(),
    verdict: Joi.string().valid('approved', 'rejected').required(),
    // approvedBeneficiaries: Joi.when('verdict', {
    //   is: 'approved',
    //   then: Joi.array().items(Joi.number().integer()).min(1).required(),
    //   otherwise: Joi.array().items(Joi.number().integer()).optional(),
    // }),
    reason: Joi.string().when('verdict', {
      is: 'rejected',
      then: Joi.string().required(),
      otherwise: Joi.string().optional(),
    }),
  }),
}; 

const createPaymentScheduler = {
  params: Joi.object().keys({
    paymentApprovalId: Joi.number().integer().required(),
  }),
  body: Joi.object().keys({
    // title: Joi.string(),
    description: Joi.string().allow(null, '').optional(),
    // payment_cycle: Joi.number().integer().min(1),
    amount_budgeted_for_payment: Joi.number().min(0),
    // beneficiaries: Joi.array().items(Joi.number().integer()).min(1).required(),
    isDefaultDocumentation: Joi.boolean(),
    documentation: Joi.array().items(Joi.object().keys({
      title: Joi.string().optional(),
      description: Joi.string().optional(),
      url: Joi.string().optional(),
    })).optional(),

  }),
};

const submitPaymentScheduler = {
  params: Joi.object().keys({
    schedulerId: Joi.number().integer().required(),
  }),
};

const reviewPaymentScheduler = {
  params: Joi.object().keys({
    schedulerId: Joi.number().integer().required(),
  }),
  body: Joi.object().keys({
    verdict: Joi.string().valid('approved', 'rejected').required(),
    reason: Joi.string().when('verdict', {
      is: 'rejected',
      then: Joi.string().required(),
      otherwise: Joi.string().optional(),
    }),
  }),
};

const accountantReviewPaymentScheduler = {
  params: Joi.object().keys({
    schedulerId: Joi.number().integer().required(),
  }),
  body: Joi.object().keys({
    verdict: Joi.string().valid('approved', 'rejected').required(),
    reason: Joi.string().when('verdict', {
      is: 'rejected',
      then: Joi.string().required(),
      otherwise: Joi.string().optional(),
    }),
  }),
};

const auditorReviewPaymentScheduler = {
  params: Joi.object().keys({
    schedulerId: Joi.number().integer().required(),
  }),
  body: Joi.object().keys({
    verdict: Joi.string().valid('approved', 'rejected').required(),
    reason: Joi.string().when('verdict', {
      is: 'rejected',
      then: Joi.string().required(),
      otherwise: Joi.string().optional(),
    }),
  }),
};

const adminReviewRelief = {
  params: Joi.object().keys({
    reliefId: Joi.number().integer().required(),
  }),
  body: Joi.object().keys({
    verdict: Joi.string().valid('approved', 'rejected').required(),
    reason: Joi.string().when('verdict', {
      is: 'rejected',
      then: Joi.string().required(),
      otherwise: Joi.string().optional(),
    }),
  }),
};

const fetchAllPaymentApprovals = {
  query: Joi.object().keys({
    reliefId: Joi.number().integer(),
    payment_cycle: Joi.number().integer(),
    status: Joi.string().valid('pending', 'approved', 'rejected'),
    title: Joi.string(),
    stateId: Joi.number().integer(),
    page: Joi.number().min(1).default(1),
    paginate: Joi.number().min(1).default(25),
    sortBy: Joi.string().valid('createdAt', 'updatedAt', 'title', 'status').default('createdAt'),
    sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
  }),
};

const fetchPaymentApprovalById = {
  params: Joi.object().keys({
    paymentApprovalId: Joi.number().integer().required(),
  }),
  query: Joi.object().keys({
    surname: Joi.string().trim().allow(''),
    firstName: Joi.string().trim().allow(''),
    otherName: Joi.string().trim().allow(''),
    stateOfResidence: Joi.string().trim().allow(''),
    fetchType: Joi.string().valid('partial', 'full').default('partial'),
    page: Joi.number().min(1).default(1),
    paginate: Joi.number().min(1).max(200).default(25),
    sortBy: Joi.string().valid('id', 'surname', 'firstName', 'otherName', 'fullName', 'stateOfResidence').default('id'),
    sortOrder: Joi.string().valid('asc', 'desc').default('asc'),
  }),
};

const fetchAllPaymentSchedulers = {
  query: Joi.object().keys({
    reliefId: Joi.number().integer(),
    userId: Joi.number().integer(),
    title: Joi.string(),
    payment_cycle: Joi.number().integer(),
    page: Joi.number().min(1),
    paginate: Joi.number().min(1),
    sortBy: Joi.string().valid('createdAt', 'updatedAt', 'title', 'payment_cycle').default('createdAt'),
    sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
  }),
};

/** POST /reliefs/payment-schedulers/initiation-mismatches — list stuck initiations; body.reset=false to dry-run only */
const resetPaymentSchedulerInitiationMismatches = {
  body: Joi.object()
    .keys({
      reset: Joi.boolean(),
    })
    .default({}),
};

const fetchPaymentSchedulerById = {
  params: Joi.object().keys({
    schedulerId: Joi.number().integer().required(),
  }),
};

const trackPaymentSchedulerView = {
  params: Joi.object().keys({
    schedulerId: Joi.number().integer().required(),
  }),
};

const updatePaymentScheduler = {
  params: Joi.object().keys({
    schedulerId: Joi.number().integer().required(),
  }),
  body: Joi.object().keys({
    title: Joi.string().optional(),
    description: Joi.string().allow(null, '').optional(),
    payment_cycle: Joi.number().integer().min(1).optional(),
    beneficiaries: Joi.array().items(Joi.number().integer()).min(0).optional(),
    isDefaultDocumentation: Joi.boolean().optional(),
    amount_budgeted_for_payment: Joi.number().min(0).optional(),
    documentation: Joi.array().items(Joi.object().keys({
      title: Joi.string().optional(),
      description: Joi.string().optional(),
      url: Joi.string().optional(),
    })).optional(),
  }).min(1),
};

const initiateReliefPayment = {
  params: Joi.object().keys({
    reliefId: Joi.number().integer().required(),
  }),
  body: Joi.object().keys({
    schedulerId: Joi.number().integer().required(),
    chunkSize: Joi.number().integer().min(100).max(5000).optional(),
  }),
};

/** TEMP: CSV pending beneficiaries → Remita (schedulerId + state). */
const initiateCsvPendingReliefPayment = {
  params: Joi.object().keys({
    reliefId: Joi.number().integer().required(),
  }),
  body: Joi.object().keys({
    schedulerId: Joi.number().integer().required(),
    state: Joi.string().trim().min(2).max(64).required(),
    csvPath: Joi.string().trim().max(512).optional(),
    chunkSize: Joi.number().integer().min(100).max(5000).optional(),
  }),
};

/** DB pending: approval list for state minus new_payments (schedulerId + state/stateId + paymentCycle). */
const initiateDbPendingReliefPayment = {
  params: Joi.object().keys({
    reliefId: Joi.number().integer().required(),
  }),
  body: Joi.object()
    .keys({
      schedulerId: Joi.number().integer().required(),
      paymentCycle: Joi.number().integer().required(),
      state: Joi.string().trim().min(2).max(64),
      stateId: Joi.number().integer(),
      chunkSize: Joi.number().integer().min(100).max(5000).optional(),
    })
    .or('state', 'stateId'),
};

const listReliefPaymentInitiationJobs = {
  params: Joi.object().keys({
    reliefId: Joi.number().integer().required(),
  }),
  query: Joi.object().keys({
    limit: Joi.number().integer().min(1).max(200).default(50),
    schedulerId: Joi.number().integer(),
    states: Joi.string().trim().allow(''),
  }),
};

const removeReliefPaymentInitiationJob = {
  params: Joi.object().keys({
    reliefId: Joi.number().integer().required(),
    bullJobId: Joi.alternatives().try(Joi.number().integer(), Joi.string().pattern(/^\d+$/)).required(),
  }),
};

const clearReliefPaymentInitiationJobs = {
  params: Joi.object().keys({
    reliefId: Joi.number().integer().required(),
  }),
  body: Joi.object()
    .keys({
      /** Comma-separated Bull states to scan and remove matching jobs (default excludes active). */
      states: Joi.string().trim().allow(''),
      schedulerId: Joi.number().integer(),
      maxRemovals: Joi.number().integer().min(1).max(2000).default(500),
    })
    .default({}),
};

const syncReliefPaymentsRemitaBatch = {
  params: Joi.object().keys({
    reliefId: Joi.number().integer().required(),
  }),
  body: Joi.object()
    .keys({
      batchRef: Joi.string().trim().min(1).required(),
      /** When true, re-query Remita for rows already marked failed (e.g. after Remita fixes a batch). */
      reconcileFailed: Joi.boolean(),
    })
    .required(),
};

const getPaymentStatus = {
  params: Joi.object().keys({
    reliefId: Joi.number().integer().required(),
    schedulerId: Joi.number().integer().required(),
  }),
};

const getReliefPayments = {
  params: Joi.object().keys({
    reliefId: Joi.number().integer().required(),
  }),
  query: Joi.object().keys({
    status: Joi.string().valid('pending', 'processing', 'success', 'failed'),
    schedulerId: Joi.number().integer(),
    // Backward-compatible alias (not documented)
    reliefSchedulerId: Joi.number().integer(),
    stateId: Joi.number().integer(),
    beneficiaryId: Joi.number().integer(),
    payment_cycle: Joi.number().integer(),
    paymentIdentifier: Joi.string(),
    batchRef: Joi.string(),
    /** @deprecated No longer used; response is always per-row paginated. Kept so old clients are not rejected. */
    groupByBatchRef: Joi.boolean().truthy('true').falsy('false').optional(),
    page: Joi.number().min(1),
    paginate: Joi.number().min(1),
    sortBy: Joi.string().valid('createdAt', 'amount', 'status').default('createdAt'),
    sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
  }),
};

const addBeneficiariesToRelief = {
  params: Joi.object().keys({
    reliefId: Joi.number().integer().required(),
  }),
  body: Joi.object()
    .keys({
      beneficiaryIds: Joi.array().items(Joi.number().integer()).min(1).required(),
    })
    .required(),
};

const getReliefBeneficiaries = {
  params: Joi.object().keys({
    reliefId: Joi.number().integer().required(),
  }),
  query: Joi.object().keys({
    fetchType: Joi.string().valid('partial', 'full').default('partial'),
    q: Joi.string().trim().allow(''),
    beneficiaryId: Joi.number().integer(),
    fullName: Joi.string().trim().allow(''),
    telephoneNo: Joi.string().trim().allow(''),
    bankName: Joi.string().trim().allow(''),
    accountNo: Joi.string().trim().allow(''),
    legacyId: Joi.string().trim().allow(''),
    nin: Joi.string().trim().allow(''),
    bvn: Joi.string().trim().allow(''),
    sex: Joi.string().valid('male', 'female'),
    hasBeenVerified: Joi.boolean(),
    stateOfOrigin: Joi.string().trim().allow(''),
    stateOfResidence: Joi.string().trim().allow(''),
    ward: Joi.string().trim().allow(''),
    community: Joi.string().trim().allow(''),
    register: Joi.string().trim().allow(''),
    payment_cycle: Joi.number().integer().min(1).optional(),
    isDueForPayment: Joi.boolean(),
    tag: Joi.string().trim().max(128),
    page: Joi.number().min(1).default(1),
    paginate: Joi.number().min(1).default(25),
    sortBy: Joi.string()
      .valid('createdAt', 'updatedAt', 'fullName', 'telephoneNo', 'bankName', 'accountNo', 'beneficiaryId', 'legacyId')
      .default('createdAt'),
    sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
  }),
};

module.exports = {
  createPaymentScheduler,
  accountantReviewPaymentScheduler,
  auditorReviewPaymentScheduler,
  submitPaymentScheduler,
  reviewPaymentScheduler,
  adminReviewRelief,
  fetchAllReliefs,
  fetchMyReliefs,
  fetchReliefById,
  createRelief,
  updateReliefById,
  deleteReliefById,
  submitRelief,
  trackReliefInterventions,
  getUserIncompleteInterventions,
  fetchAllReliefConstant,
  donateToRelief,
  addMemberToRelief,
  updateMemberRole,
  removeMemberFromRelief,
  getReliefMembers,
  getReliefSettings,
  updateReliefSettings,
  expandRelief,
  fetchAllReliefExpansions,
  fetchReliefExpansionById,
  reviewReliefExpansion,
  approveRelief,
  getReliefDashboard,
  suspendRelief,
  requestPaymentApproval,
  approvePaymentApproval,
  fetchAllPaymentApprovals,
  fetchPaymentApprovalById,
  createPaymentScheduler,
  fetchAllPaymentSchedulers,
  resetPaymentSchedulerInitiationMismatches,
  fetchPaymentSchedulerById,
  trackPaymentSchedulerView,
  updatePaymentScheduler,
  adminReviewRelief,
  initiateReliefPayment,
  initiateCsvPendingReliefPayment,
  initiateDbPendingReliefPayment,
  listReliefPaymentInitiationJobs,
  removeReliefPaymentInitiationJob,
  clearReliefPaymentInitiationJobs,
  syncReliefPaymentsRemitaBatch,
  getPaymentStatus,
  getReliefPayments,
  addBeneficiariesToRelief,
  getReliefBeneficiaries,
};
