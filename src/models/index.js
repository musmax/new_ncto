const { User } = require('./user.model');
const { Role } = require('./role.model');
const { Permission } = require('./permission.model');
const { MessageTemplate } = require('./message_template.model');
const { Variable } = require('./variable.model');
const { Token } = require('./token.model');
const { Media } = require('./media.model');
const { State } = require('./state.model');
const { City } = require('./city.model');
const { Country } = require('./country.model');
const { Relief } = require('./relief.model');
const { Region } = require('./region.model');
const { ReliefSponsor } = require('./reliefSponsor.model');
const { ReliefReliefSponsor } = require('./reliefReliefSponsor.model');
const { ReliefQuota } = require('./reliefQuota.model');
const { Beneficiary } = require('./beneficiary.model');
const { Review } = require('./review.model');


exports.association = () => {
  // User - Token
  User.hasOne(Token, { foreignKey: 'userId', as: 'userToken' });
  Token.belongsTo(User, { foreignKey: 'userId', as: 'userToken' });

  // Role - Permission
  Role.belongsToMany(Permission, { through: 'role_permission' });
  Permission.belongsToMany(Role, { through: 'role_permission' });

  // User - Role
  User.belongsToMany(Role, { through: 'user_role' });
  Role.belongsToMany(User, { through: 'user_role' });

  // Message Template - Variable
  MessageTemplate.belongsToMany(Variable, { through: 'message_variable' });
  Variable.belongsToMany(MessageTemplate, { through: 'message_variable' });

  // User - Message Template
  User.belongsToMany(MessageTemplate, { through: 'user_message_template' });
  MessageTemplate.belongsToMany(User, { through: 'user_message_template' });

  // User - Media
  User.hasMany(Media, { foreignKey: 'userId', as: 'media' });
  Media.belongsTo(User, { foreignKey: 'userId', as: 'media' });
};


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
Relief.belongsToMany(Region, { through: 'relief_regions' });
Region.belongsToMany(Relief, { through: 'relief_regions' });

// Relief- State (many to many)
Relief.belongsToMany(State, { through: 'relief_states' });
State.belongsToMany(Relief, { through: 'relief_states' });

// Relief- City (many to many)
Relief.belongsToMany(City, { through: 'relief_cities' });
City.belongsToMany(Relief, { through: 'relief_cities' });

// Relief- Country (many to many)
Relief.belongsToMany(Country, { through: 'relief_countries' });
Country.belongsToMany(Relief, { through: 'relief_countries' });

// Relief - ReliefSponsor (many to many with contribution amount)
Relief.belongsToMany(ReliefSponsor, { 
  through: ReliefReliefSponsor, 
  foreignKey: 'reliefId',
  otherKey: 'reliefSponsorId',
  as: 'sponsors' 
});
ReliefSponsor.belongsToMany(Relief, { 
  through: ReliefReliefSponsor, 
  foreignKey: 'reliefSponsorId',
  otherKey: 'reliefId',
  as: 'reliefs' 
});

// Relief - Beneficiary (many to many)
Relief.belongsToMany(Beneficiary, { through: 'relief_beneficiaries', as: 'beneficiaries' });
Beneficiary.belongsToMany(Relief, { through: 'relief_beneficiaries', as: 'reliefs' });

// Relief - ReliefQuota (one to many)
Relief.hasMany(ReliefQuota, { foreignKey: 'reliefId', as: 'relief_quotas' });
ReliefQuota.belongsTo(Relief, { foreignKey: 'reliefId', as: 'relief_quotas' });

// Relief - Review (one to many)
Relief.hasMany(Review, { foreignKey: 'reliefId', as: 'reviews' });
Review.belongsTo(Relief, { foreignKey: 'reliefId', as: 'relief' });

//  // State - Beneficiary
//  State.hasMany(Beneficiary, { foreignKey: 'stateOfOriginId', as: 'beneficiary_state_origin' });
//  Beneficiary.belongsTo(State, { foreignKey: 'stateOfOriginId', as: 'beneficiary_state_origin' });

//  // City - Beneficiary
//  City.hasMany(Beneficiary, { foreignKey: 'cityOfOriginId', as: 'beneficiary_city_origin' });
//  Beneficiary.belongsTo(City, { foreignKey: 'cityOfOriginId', as: 'beneficiary_city_origin' });

//  // State - Beneficiary
//  State.hasMany(Beneficiary, { foreignKey: 'stateOfResidenceId', as: 'beneficiary_state_of_residence' });
//  Beneficiary.belongsTo(State, { foreignKey: 'stateOfResidenceId', as: 'beneficiary_state_of_residence' });

//  // City - Beneficiary
//  City.hasMany(Beneficiary, { foreignKey: 'cityOfResidenceId', as: 'beneficiary_city_of_residence' });
//  Beneficiary.belongsTo(City, { foreignKey: 'cityOfResidenceId', as: 'beneficiary_city_of_residence' });

// Relief - User(one to one)
User.hasOne(Relief, { foreignKey: 'userId', as: 'relief_reviewer' });
Relief.belongsTo(User, { foreignKey: 'userId', as: 'relief_reviewer' });

// User - Review (one to many)
User.hasMany(Review, { foreignKey: 'userId', as: 'reviews' });
Review.belongsTo(User, { foreignKey: 'userId', as: 'user' });

