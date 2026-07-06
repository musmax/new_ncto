const { User } = require('./user.model');
const { Role } = require('./role.model');
const { Permission } = require('./permission.model');
const { MessageTemplate } = require('./message_template.model');
const { Variable } = require('./variable.model');
const { Country } = require('./country.model');
const { State } = require('./state.model');
const { City } = require('./city.model');
const { Region } = require('./region.model');
const { Relief } = require('./relief.model');
const { ReliefSponsor } = require('./reliefSponsor.model');
const { ReliefReliefSponsor } = require('./reliefReliefSponsor.model');
const { ReliefQuota } = require('./reliefQuota.model');
const { Beneficiary } = require('./beneficiary.model');
const { Payment } = require('./payment.model');
const { Review } = require('./review.model');
const { Module } = require('./module.model');
const { Department } = require('./department.model');
const { Organisation } = require('./organisation.model');
const { Token } = require('./token.model');
const { Media } = require('./media.model');
const { Currency } = require('./currency.model');
const { ReliefMember } = require('./reliefMember.model');
const { ReliefSetting } = require('./reliefSetting.model');
const { ReliefRole } = require('./reliefRole.model');
const { ReliefExpansionRate } = require('./relief_expansion_rate.model');
const { PaymentApproval } = require('./payment_approval.model');
const { BeneficiaryPaymentSummary } = require('./beneficiaryPaymentSummary.model');
const { Notification } = require('./notification.model');
const { Bank } = require('./bank.model');
const { ReliefPaymentScheduler } = require('./reliefPaymentScheduler.model');
const { ReliefPaymentSchedulerBeneficiary } = require('./reliefPaymentSchedulerBeneficiary.model');
const { AdminReview } = require('./adminReview.model');
const { ReliefPaymentApprovalBeneficiary } = require('./reliefPaymentApprovalBeneficiary.model');
const { ReliefPaymentApprovalApprovedBeneficiary } = require('./reliefPaymentApprovalApprovedBeneficiary.model');
const { ReliefRequestPayment } = require('./reliefRequestPayment.model');
const { ReliefRequestPaymentApproved } = require('./reliefRequestPaymentApproved.model');
const { RealReliefRequestPayment } = require('./realReliefRequestPayment.model');
const { RealReliefRequestPaymentApproved } = require('./realReliefRequestPaymentApproved.model');
const { NewPayment } = require('./new_payment.model');
const { AuditorReview } = require('./auditor_review.model');
const { AccountantReview } = require('./accountant_review.model');
const { BeneficiaryIntervention } = require('./beneficiaryIntervention.model');
const { InterventionBeneficiary } = require('./InterventionBeneficiary.model');
const { NewBeneficiary } = require('./new_beneficiary.model');
const { NewInterventionBeneficiary } = require('./newInterventionBeneficiary.model');
const { FinalInterventionBeneficiary } = require('./finalInterventionBeneficiary.model');
const { FinalBeneficiary } = require('./final_beneficiary.model');
const { nctoBeneficiary } = require('./ncto_beneficiary.model');
const { nctoInterventionBeneficiary } = require('./nctoInterventionBeneficiary.model');
const { realBeneficiary, RealBeneficiary } = require('./real_beneficiary.model');
const { realInterventionBeneficiary, RealInterventionBeneficiary } = require('./realnctoInterventionBeneficiary.model');
const { PaymentTag } = require('./paymentTag.model');
const { GrmIssue } = require('./grmIssue.model');
const { GrmComplainant } = require('./grmComplainant.model');

exports.association = () => {
  // User - Token
  User.hasOne(Token, { foreignKey: 'userId', as: 'userToken' });
  Token.belongsTo(User, { foreignKey: 'userId', as: 'userToken' });

  // User - Notification (one to many)
  User.hasMany(Notification, { foreignKey: 'userId', as: 'notifications' });
  Notification.belongsTo(User, { foreignKey: 'userId', as: 'user' });

  // Role - Permission (System Roles)
  Role.belongsToMany(Permission, { through: 'role_permission' });
  Permission.belongsToMany(Role, { through: 'role_permission' });

  // User - Role
  User.belongsToMany(Role, { through: 'user_role', as: 'roles' });
  Role.belongsToMany(User, { through: 'user_role', as: 'users' });

  // Relief Role - Permission (Relief Roles)
  ReliefRole.belongsToMany(Permission, {
    through: 'relief_role_permissions',
    foreignKey: 'reliefRoleId',
    otherKey: 'permissionId'
  });
  Permission.belongsToMany(ReliefRole, {
    through: 'relief_role_permissions',
    foreignKey: 'permissionId',
    otherKey: 'reliefRoleId'
  });

  // User - Message Template
  User.belongsToMany(MessageTemplate, { through: 'user_message_template' });
  MessageTemplate.belongsToMany(User, { through: 'user_message_template' });

  // Message Template - Variable
  MessageTemplate.belongsToMany(Variable, { through: 'message_variable' });
  Variable.belongsToMany(MessageTemplate, { through: 'message_variable' });

  // User - Media
  User.hasMany(Media, { foreignKey: 'userId', as: 'media' });
  Media.belongsTo(User, { foreignKey: 'userId', as: 'media' });

  /**
   * location mgt
   */
  Country.hasOne(State, { foreignKey: 'countryId', as: 'country_state' });
  State.belongsTo(Country, { foreignKey: 'countryId', as: 'country_state' });

  State.hasMany(City, { foreignKey: 'stateId', as: 'state_cities' });
  City.belongsTo(State, { foreignKey: 'stateId', as: 'state_cities' });

  // State - ReliefQuota
  State.hasMany(ReliefQuota, { foreignKey: 'stateId', as: 'state_quotas' });
  ReliefQuota.belongsTo(State, { foreignKey: 'stateId', as: 'state_quotas' });

  /**
   * Relief mgt
   */
  // Relief- Region (many to many)
  Relief.belongsToMany(Region, { through: 'relief_regions', as: 'regions' });
  Region.belongsToMany(Relief, { through: 'relief_regions', as: 'reliefs' });

  // Relief- State (many to many)
  Relief.belongsToMany(State, { through: 'relief_states', as: 'states' });
  State.belongsToMany(Relief, { through: 'relief_states', as: 'reliefs' });

  Relief.hasMany(PaymentApproval, { foreignKey: 'reliefId', as: 'paymentApproval' });
  PaymentApproval.belongsTo(Relief, { foreignKey: 'reliefId', as: 'relief' });

  User.hasOne(PaymentApproval, { foreignKey: 'requestedBy', as: 'requester' });
  PaymentApproval.belongsTo(User, { foreignKey: 'requestedBy', as: 'requester' });

  User.hasOne(PaymentApproval, { foreignKey: 'approvedBy', as: 'approver' });
  PaymentApproval.belongsTo(User, { foreignKey: 'approvedBy', as: 'approver' });


  // Relief- ReliefExpansionRate (one to many)
  Relief.hasMany(ReliefExpansionRate, { foreignKey: 'reliefId', as: 'expansionRates' });
  ReliefExpansionRate.belongsTo(Relief, { foreignKey: 'reliefId', as: 'relief' });

  // ReliefExpansionRate- State (many to many)
  ReliefExpansionRate.belongsToMany(State, { through: 'relief_expansion_rate_states', as: 'states' });
  State.belongsToMany(ReliefExpansionRate, { through: 'relief_expansion_rate_states', as: 'expansionRates' });

  // ReliefExpansionRate- City (many to many)
  ReliefExpansionRate.belongsToMany(City, { through: 'relief_expansion_rate_cities', as: 'cities' });
  City.belongsToMany(ReliefExpansionRate, { through: 'relief_expansion_rate_cities', as: 'expansionRates' });

  // ReliefExpansionRate- ReliefQuota (many to many)
  ReliefExpansionRate.belongsToMany(ReliefQuota, { through: 'relief_expansion_rate_quotas', as: 'quotas' });
  ReliefQuota.belongsToMany(ReliefExpansionRate, { through: 'relief_expansion_rate_quotas', as: 'expansionRates' });

  // Organisation - User (many to many)
  Organisation.belongsToMany(User, { through: 'organisation_users', as: 'organisations_users' });
  User.belongsToMany(Organisation, { through: 'organisation_users', as: 'organisations' });

  // Organisation - Role
  Organisation.hasMany(Role, { foreignKey: 'organizationId', as: 'organizationRoles' });
  Role.belongsTo(Organisation, { foreignKey: 'organizationId', as: 'organisation' });

  // Relief- City (many to many)
  Relief.belongsToMany(City, { through: 'relief_cities', as: 'cities' });
  City.belongsToMany(Relief, { through: 'relief_cities', as: 'reliefs' });

  // Relief- Country (many to many)
  Relief.belongsToMany(Country, { through: 'relief_countries', as: 'countries' });
  Country.belongsToMany(Relief, { through: 'relief_countries', as: 'reliefs' });

  // Relief - ReliefSponsor (many to many with contribution amount)
  Relief.belongsToMany(ReliefSponsor, {
    through: ReliefReliefSponsor,
    foreignKey: 'reliefId',
    otherKey: 'reliefSponsorId',
    as: 'sponsors',
  });
  ReliefSponsor.belongsToMany(Relief, {
    through: ReliefReliefSponsor,
    foreignKey: 'reliefSponsorId',
    otherKey: 'reliefId',
    as: 'reliefs',
  });

  // User - Beneficiary (one to one)
  User.hasOne(Beneficiary, { foreignKey: 'userId', as: 'beneficiary' });
  Beneficiary.belongsTo(User, { foreignKey: 'userId', as: 'user' });

  // Relief - Beneficiary (many to many)
  // Relief.belongsToMany(Beneficiary, { through: InterventionBeneficiary, as: 'intervention_beneficiaries' });
  // Beneficiary.belongsToMany(Relief, { through: InterventionBeneficiary, as: 'intervention_reliefs' });
  
  // Relief - Beneficiary (many to many)
  // Relief.belongsToMany(nctoBeneficiary, { through: nctoInterventionBeneficiary, as: 'ncto_intervention_beneficiaries', foreignKey: 'reliefId' });
  // nctoBeneficiary.belongsToMany(Relief, { through: nctoInterventionBeneficiary, as: 'ncto_intervention_reliefs', foreignKey: 'nctobeneficiaryId' });

  Relief.belongsToMany(RealBeneficiary, { through: RealInterventionBeneficiary, as: 'real_intervention_beneficiaries', foreignKey: 'reliefId' });
  RealBeneficiary.belongsToMany(Relief, { through: RealInterventionBeneficiary, as: 'real_intervention_reliefs', foreignKey: 'realBeneficiaryId' });
  
  // Relief - Beneficiary (many to many)
  // Relief.belongsToMany(NewBeneficiary, { through: NewInterventionBeneficiary, as: 'new_intervention_beneficiaries' });
  // NewBeneficiary.belongsToMany(Relief, { through: NewInterventionBeneficiary, as: 'new_intervention_reliefs' });

  // Relief.belongsToMany(FinalBeneficiary, { through: FinalInterventionBeneficiary, as: 'final_intervention_beneficiaries' });
  // FinalBeneficiary.belongsToMany(Relief, { through: FinalInterventionBeneficiary, as: 'final_intervention_reliefs' });

  Relief.belongsToMany(Beneficiary, { through: 'relief_beneficiaries', as: 'beneficiaries' });
  Beneficiary.belongsToMany(Relief, { through: 'relief_beneficiaries', as: 'reliefs' });

  // Relief (Intervention) - BeneficiaryIntervention (one to many)
  Relief.hasMany(BeneficiaryIntervention, { foreignKey: 'reliefId', as: 'relief_intervention_beneficiaries' });
  BeneficiaryIntervention.belongsTo(Relief, { foreignKey: 'reliefId', as: 'relief_intervention_beneficiaries' });

  // Beneficiary - BeneficiaryIntervention (one to many)
  Beneficiary.hasMany(BeneficiaryIntervention, { foreignKey: 'beneficiaryId', as: 'beneficiary_interventions' });
  BeneficiaryIntervention.belongsTo(Beneficiary, { foreignKey: 'beneficiaryId', as: 'beneficiary_interventions' });

  // Payment associations
  // Relief - Payment (one to many)
  Relief.hasMany(Payment, { foreignKey: 'reliefId', as: 'payments' });
  Payment.belongsTo(Relief, { foreignKey: 'reliefId', as: 'relief' });

  // Beneficiary - Payment (one to many)
  Beneficiary.hasMany(Payment, { foreignKey: 'beneficiaryId', as: 'payments' });
  Payment.belongsTo(Beneficiary, { foreignKey: 'beneficiaryId', as: 'beneficiary' });

  // BeneficiaryPaymentSummary associations
  // Relief - BeneficiaryPaymentSummary (one to many)
  Relief.hasMany(BeneficiaryPaymentSummary, { foreignKey: 'reliefId', as: 'beneficiaryPaymentSummaries' });
  BeneficiaryPaymentSummary.belongsTo(Relief, { foreignKey: 'reliefId', as: 'relief' });

  // Beneficiary - BeneficiaryPaymentSummary (one to many)
  Beneficiary.hasMany(BeneficiaryPaymentSummary, { foreignKey: 'beneficiaryId', as: 'paymentSummaries' });
  BeneficiaryPaymentSummary.belongsTo(Beneficiary, { foreignKey: 'beneficiaryId', as: 'beneficiary' });

  // RealBeneficiary - BeneficiaryPaymentSummary (legacy table; real rows use realBeneficiaryId)
  RealBeneficiary.hasMany(BeneficiaryPaymentSummary, { foreignKey: 'realBeneficiaryId', as: 'real_payment_summaries' });
  BeneficiaryPaymentSummary.belongsTo(RealBeneficiary, { foreignKey: 'realBeneficiaryId', as: 'real_beneficiary_summary' });

  // Relief - Module (many to many)
  Relief.belongsToMany(Module, { through: 'relief_modules', as: 'modules' });
  Module.belongsToMany(Relief, { through: 'relief_modules', as: 'reliefs' });

  // Relief - Department (many to many)
  Relief.belongsToMany(Department, { through: 'relief_departments', as: 'accessDepartments' });
  Department.belongsToMany(Relief, { through: 'relief_departments', as: 'reliefs' });

  // Relief - ReliefQuota (one to many)
  Relief.hasMany(ReliefQuota, { foreignKey: 'reliefId', as: 'relief_quotas' });
  ReliefQuota.belongsTo(Relief, { foreignKey: 'reliefId', as: 'relief_quotas' });

  // Relief - Review (one to many)
  Relief.hasMany(Review, { foreignKey: 'reliefId', as: 'reviews' });
  Review.belongsTo(Relief, { foreignKey: 'reliefId', as: 'relief' });

  // Relief - User (Member) through ReliefMember
  Relief.belongsToMany(User, {
    through: ReliefMember,
    foreignKey: 'reliefId',
    otherKey: 'userId',
    as: 'members',
  });
  User.belongsToMany(Relief, {
    through: ReliefMember,
    foreignKey: 'userId',
    otherKey: 'reliefId',
    as: 'memberReliefs',
  });


  // Relief - ReliefPaymentScheduler
  Relief.hasMany(ReliefPaymentScheduler, { foreignKey: 'reliefId', as: 'paymentsSchedulers' });
  ReliefPaymentScheduler.belongsTo(Relief, { foreignKey: 'reliefId', as: 'reliefss' });

  // ReliefMember associations for direct querying
  ReliefMember.belongsTo(User, { foreignKey: 'userId', as: 'user' });
  User.hasMany(ReliefMember, { foreignKey: 'userId', as: 'reliefMemberships' });

  ReliefMember.belongsTo(Relief, { foreignKey: 'reliefId', as: 'relief' });
  Relief.hasMany(ReliefMember, { foreignKey: 'reliefId', as: 'reliefMembers' });

  // ReliefMember - ReliefRole (Updated)
  ReliefMember.belongsTo(ReliefRole, { foreignKey: 'reliefRoleId', as: 'reliefRole' });
  ReliefRole.hasMany(ReliefMember, { foreignKey: 'reliefRoleId', as: 'members' });

  // ReliefRole - Relief (New)
  ReliefRole.belongsTo(Relief, { foreignKey: 'reliefId', as: 'relief' });
  Relief.hasMany(ReliefRole, { foreignKey: 'reliefId', as: 'roles' });

  // ReliefRole - User (Creator)
  ReliefRole.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' });

  // Relief - ReliefSetting
  Relief.hasMany(ReliefSetting, { foreignKey: 'reliefId', as: 'settings' });
  ReliefSetting.belongsTo(Relief, { foreignKey: 'reliefId', as: 'relief' });

  // User - Relief (one to many for creators)
  User.hasMany(Relief, { foreignKey: 'createdBy', as: 'createdReliefs' });
  Relief.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' });

  // User - Review (one to many)
  User.hasMany(Review, { foreignKey: 'userId', as: 'reviews' });
  Review.belongsTo(User, { foreignKey: 'userId', as: 'user' });

  // User - Organisation (one to many)
  User.hasOne(Organisation, { foreignKey: 'createdBy', as: 'createdOrganisations' });
  Organisation.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' });

  // Relief - Currency
  Relief.belongsTo(Currency, { foreignKey: 'currency', targetKey: 'code', as: 'reliefCurrency', constraints: false });
  Currency.hasMany(Relief, { foreignKey: 'currency', sourceKey: 'code', as: 'reliefs' });

  // ReliefReliefSponsor - Currency
  ReliefReliefSponsor.belongsTo(Currency, { foreignKey: 'currency', targetKey: 'code', as: 'contributionCurrency' });
  Currency.hasMany(ReliefReliefSponsor, { foreignKey: 'currency', sourceKey: 'code', as: 'sponsorContributions' });

  /**
   * Organisation management
   */
  // Organisation - Department (one to many)
  Organisation.hasMany(Department, {
    foreignKey: 'organizationId',
    as: 'departments',
    constraints: false, // Disable foreign key constraint
  });
  Department.belongsTo(Organisation, {
    foreignKey: 'organizationId',
    as: 'organisation',
    constraints: false, // Disable foreign key constraint
  });

  User.hasOne(Relief, { foreignKey: 'suspendedBy', as: 'suspender' });
  Relief.belongsTo(User, { foreignKey: 'suspendedBy', as: 'relief' });

  // Organisation - User (one to many)
  Organisation.hasMany(User, {
    foreignKey: 'organizationId',
    as: 'users',
    constraints: false, // Disable foreign key constraint
  });
  User.belongsTo(Organisation, {
    foreignKey: 'organizationId',
    as: 'organisation',
    constraints: false, // Disable foreign key constraint
  });

  // User - Department (many to one)
  // A user belongs to one department, a department has many users
  // Note: Foreign key constraint is disabled to avoid "too many keys" MySQL error
  Department.hasMany(User, {
    foreignKey: 'departmentId',
    as: 'users',
    constraints: false, // Disable foreign key constraint
  });
  User.belongsTo(Department, {
    foreignKey: 'departmentId',
    as: 'department',
    constraints: false, // Disable foreign key constraint
  });

  // GRM Issue - User (creator / last updater)
  GrmIssue.belongsTo(User, { foreignKey: 'createdBy', as: 'creator', constraints: false });
  GrmIssue.belongsTo(User, { foreignKey: 'lastUpdatedBy', as: 'lastUpdater', constraints: false });
  User.hasMany(GrmIssue, { foreignKey: 'createdBy', as: 'createdGrmIssues', constraints: false });
  User.hasMany(GrmIssue, { foreignKey: 'lastUpdatedBy', as: 'updatedGrmIssues', constraints: false });

  // GRM Complainant - Issues
  GrmComplainant.hasMany(GrmIssue, { foreignKey: 'complainantId', as: 'issues', constraints: false });
  GrmIssue.belongsTo(GrmComplainant, { foreignKey: 'complainantId', as: 'complainant', constraints: false });
  GrmComplainant.belongsTo(User, { foreignKey: 'createdBy', as: 'creator', constraints: false });
  GrmComplainant.belongsTo(User, { foreignKey: 'lastUpdatedBy', as: 'lastUpdater', constraints: false });
};

// Organisation - Relief (one to many)
Organisation.hasMany(Relief, {
  foreignKey: 'organizationId',
  as: 'reliefs',
  constraints: false, // Disable foreign key constraint if needed
});

Relief.belongsTo(Organisation, {
  foreignKey: 'organizationId',
  as: 'organisation',
  constraints: false, // Disable foreign key constraint if needed
});

// PaymentApproval - ReliefPaymentScheduler (one to many) - schedulers attached to the approval
PaymentApproval.hasMany(ReliefPaymentScheduler, { foreignKey: 'paymentApprovalId', as: 'paymentSchedulers' });
ReliefPaymentScheduler.belongsTo(PaymentApproval, { foreignKey: 'paymentApprovalId', as: 'paymentApproval' });

// User - ReliefPaymentScheduler (one to one)
User.hasOne(ReliefPaymentScheduler, { foreignKey: 'userId', as: 'schedule_by' });
ReliefPaymentScheduler.belongsTo(User, { foreignKey: 'userId', as: 'schedule_by' });

// ReliefPaymentScheduler - Beneficiary (many to many)
ReliefPaymentScheduler.belongsToMany(Beneficiary, { through: ReliefPaymentSchedulerBeneficiary, foreignKey: 'reliefPaymentSchedulerId', as: 'beneficiaries' });
Beneficiary.belongsToMany(ReliefPaymentScheduler, { through: ReliefPaymentSchedulerBeneficiary, foreignKey: 'beneficiaryId', as: 'paymentSchedulers' });

// Payment - ReliefPaymentScheduler (many to one)
Payment.belongsTo(ReliefPaymentScheduler, { foreignKey: 'reliefPaymentSchedulerId', as: 'paymentScheduler' });
ReliefPaymentScheduler.hasMany(Payment, { foreignKey: 'reliefPaymentSchedulerId', as: 'payments' });

// ReliefPaymentScheduler - Review (one to many)
ReliefPaymentScheduler.hasMany(Review, { foreignKey: 'reliefPaymentSchedulerId', as: 'schedulerReviews' });
Review.belongsTo(ReliefPaymentScheduler, { foreignKey: 'reliefPaymentSchedulerId', as: 'schedulerReview' });


// Relief - AdminReview (one to many)
Relief.hasMany(AdminReview, { foreignKey: 'reliefId', as: 'adminReviews' });
AdminReview.belongsTo(Relief, { foreignKey: 'reliefId', as: 'relief' });

// User - AdminReview(one to one)
User.hasOne(AdminReview, { foreignKey: 'userId', as: 'admin_reviewer' });
AdminReview.belongsTo(User, { foreignKey: 'userId', as: 'admin_reviewer' });

// User - Review (scheduler reviewer)
User.hasOne(Review, { foreignKey: 'schedulerReviewerId', as: 'schedulerReviewer' });
Review.belongsTo(User, { foreignKey: 'schedulerReviewerId', as: 'schedulerReviewer' });

  // Beneficiaries - Approval (many to many) - selected
  Beneficiary.belongsToMany(PaymentApproval, { through: ReliefRequestPayment, foreignKey: 'beneficiaryId', as: 'paymentApprovalRequests' });
  PaymentApproval.belongsToMany(Beneficiary, { through: ReliefRequestPayment, foreignKey: 'paymentApprovalId', as: 'paymentApprovalRequests' });

  // RealBeneficiaries - Approval (many to many) - selected (new source of truth)
  RealBeneficiary.belongsToMany(PaymentApproval, { through: RealReliefRequestPayment, foreignKey: 'realBeneficiaryId', as: 'paymentApprovalRequests' });
  PaymentApproval.belongsToMany(RealBeneficiary, { through: RealReliefRequestPayment, foreignKey: 'paymentApprovalId', as: 'realPaymentApprovalRequests' });
  // Beneficiary.belongsToMany(PaymentApproval, { through: ReliefPaymentApprovalBeneficiary, foreignKey: 'beneficiaryId', as: 'selectedBeneficiaryApprovals' });
  // PaymentApproval.belongsToMany(Beneficiary, { through: ReliefPaymentApprovalBeneficiary, foreignKey: 'paymentApprovalId', as: 'selectedBeneficiaries' });
  // Beneficiaries - Approval (many to many) - approved
  Beneficiary.belongsToMany(PaymentApproval, { through: ReliefRequestPaymentApproved, foreignKey: 'beneficiaryId', as: 'approvedPaymentRequestBeneficiaries' });
  PaymentApproval.belongsToMany(Beneficiary, { through: ReliefRequestPaymentApproved, foreignKey: 'paymentApprovalId', as: 'approvedPaymentRequestBeneficiaries' });


  // RealBeneficiaries - Approval (many to many) - approved (new source of truth)
  RealBeneficiary.belongsToMany(PaymentApproval, { through: RealReliefRequestPaymentApproved, foreignKey: 'realBeneficiaryId', as: 'approvedPaymentRequestBeneficiaries' });
  PaymentApproval.belongsToMany(RealBeneficiary, { through: RealReliefRequestPaymentApproved, foreignKey: 'paymentApprovalId', as: 'realApprovedPaymentRequestBeneficiaries' });
  // State - PaymentApproval (one to one)
  State.hasOne(PaymentApproval, { foreignKey: 'stateId', as: 'approval_state' });
  PaymentApproval.belongsTo(State, { foreignKey: 'stateId', as: 'approval_state' });
  
  // State - NewPayment (one to one)
  State.hasOne(NewPayment, { foreignKey: 'stateId', as: 'payment_state' });
  NewPayment.belongsTo(State, { foreignKey: 'stateId', as: 'payment_state' });

  // Relief - NewPayment (one to many)
  Relief.hasMany(NewPayment, { foreignKey: 'reliefId', as: 'relief_new_payments' });
  NewPayment.belongsTo(Relief, { foreignKey: 'reliefId', as: 'relief_new_payments' });
  
  ReliefPaymentScheduler.hasMany(NewPayment, { foreignKey: 'schedulerId', as: 'relief_new_payments_schedulers' });
  NewPayment.belongsTo(ReliefPaymentScheduler, { foreignKey: 'schedulerId', as: 'relief_new_payments_schedulers' });
  
  // PaymentApproval - NewPayment (one to many)
  PaymentApproval.hasMany(NewPayment, { foreignKey: 'paymentApprovalId', as: 'new_payments' });  
  NewPayment.belongsTo(PaymentApproval, { foreignKey: 'paymentApprovalId', as: 'new_payments' });

  // Beneficiary - NewPayment (one to many)
  Beneficiary.hasMany(NewPayment, { foreignKey: 'beneficiaryId', as: 'beneficiary_new_payments' });
  NewPayment.belongsTo(Beneficiary, { foreignKey: 'beneficiaryId', as: 'beneficiary_new_payments' });

  // RealBeneficiary - NewPayment (one to many; real-beneficiary payment rows)
  RealBeneficiary.hasMany(NewPayment, { foreignKey: 'realBeneficiaryId', as: 'real_beneficiary_new_payments' });
  NewPayment.belongsTo(RealBeneficiary, { foreignKey: 'realBeneficiaryId', as: 'real_beneficiary_new_payments' }); 

  State.hasOne(Payment, { foreignKey: 'stateId', as: 'state_payment' });
  Payment.belongsTo(State, { foreignKey: 'stateId', as: 'state_payment' }); 

   ReliefPaymentScheduler.hasOne(Payment, { foreignKey: 'schedulerId', as: 'scheduler_payment' });
  Payment.belongsTo(ReliefPaymentScheduler, { foreignKey: 'schedulerId', as: 'scheduler_payment' });

PaymentApproval.hasOne(Payment, { foreignKey: 'approvalId', as: 'approval_new_payments' });
 Payment.belongsTo(PaymentApproval, { foreignKey: 'approvalId', as: 'approval_new_payment' });

  // ReliefPaymentScheduler - Review (one to many)
ReliefPaymentScheduler.hasMany(AuditorReview, { foreignKey: 'reliefPaymentSchedulerId', as: 'schedulerAuditorReviews' });
AuditorReview.belongsTo(ReliefPaymentScheduler, { foreignKey: 'reliefPaymentSchedulerId', as: 'schedulerAuditorReview' });

 // User - AuditorReview (one to one)
 User.hasOne(AuditorReview, { foreignKey: 'auditorId', as: 'scheduler_reviewer_auditor' });
 AuditorReview.belongsTo(User, { foreignKey: 'auditorId', as: 'scheduler_reviewer_auditor' });

// ReliefPaymentScheduler - Review (one to many)
ReliefPaymentScheduler.hasMany(AccountantReview, { foreignKey: 'reliefPaymentSchedulerId', as: 'schedulerAccountantReviews' });
AccountantReview.belongsTo(ReliefPaymentScheduler, { foreignKey: 'reliefPaymentSchedulerId', as: 'schedulerAccountantReview' });

// User - AccountantReview (one to one)
User.hasOne(AccountantReview, { foreignKey: 'accountantId', as: 'scheduler_reviewer_accountant' });
AccountantReview.belongsTo(User, { foreignKey: 'accountantId', as: 'scheduler_reviewer_accountant' });

  Relief.hasMany(PaymentTag, { foreignKey: 'reliefId', as: 'paymentTags' });
  PaymentTag.belongsTo(Relief, { foreignKey: 'reliefId', as: 'relief' });
  User.hasMany(PaymentTag, { foreignKey: 'userId', as: 'paymentTags' });
  PaymentTag.belongsTo(User, { foreignKey: 'userId', as: 'uploader' });

module.exports = {
  association: exports.association,
  User,
  Role,
  Permission,
  MessageTemplate,
  Variable,
  Country,
  State,
  City,
  Region,
  Relief,
  ReliefSponsor,
  ReliefReliefSponsor,
  ReliefQuota,
  Beneficiary,
  Payment,
  Review,
  Module,
  Department,
  Organisation,
  Token,
  Media,
  Currency,
  ReliefMember,
  ReliefSetting,
  ReliefRole,
  BeneficiaryPaymentSummary,
  Notification,
  BeneficiaryIntervention,
  PaymentTag,
  GrmIssue,
  GrmComplainant,
};
