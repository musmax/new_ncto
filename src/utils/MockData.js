const logger = require('../config/logger');
const { Role } = require('../models/role.model');
const { Permission } = require('../models/permission.model');
const { User } = require('../models/user.model');
const { Variable } = require('../models/variable.model');
const { MessageTemplate } = require('../models/message_template.model');
const { Country } = require('../models/country.model');
const { createMessageTemplate } = require('../services/message_template.service');
const { createUser } = require('../services/user.service');
const { countries } = require('./constants');
const { State } = require('../models/state.model');
const { City } = require('../models/city.model');
const { Region } = require('../models/region.model');

const setAdminPermissions = async () => {
  const adminRole = await Role.findOne({ where: { name: 'admin' } });
  const adminPermissions = await Permission.findAll();
  await adminRole.setPermissions(adminPermissions);
};

const setUserPermissions = async () => {
  const userRole = await Role.findOne({ where: { name: 'user' } });
  const permissionsValue = ['users.view', 'users.manage'];
  const userPermissions = await Permission.findAll({ where: { value: permissionsValue } });
  await userRole.setPermissions(userPermissions);
};

const createRoles = async () => {
  // create roles
  const roles = [
    {
      name: 'user',
      description: 'all users',
      isSystem: true,
    },
    {
      name: 'admin',
      description: 'system admin with access to all features',
      isSystem: true,
    },
  ];

  //   get existing roles
  const allRoles = await Role.findAll();

  //   if role is empty bulk create roles
  if (allRoles.length === 0 || allRoles.length !== roles.length) {
    // filter for roles that do not exist
    const filteredRoles = roles.filter((role) => !allRoles.find((r) => r.dataValues.name === role.name));
    await Role.bulkCreate(filteredRoles);
    logger.info('roles created'.rainbow);
  }
};

const createVariables = async () => {
  // create variables
  const variables = [
    {
      name: 'lastName',
    },
    {
      name: 'firstName',
    },
    {
      name: 'token',
    },
    {
      name: 'code',
    },
  ];

  //   get existing variables
  const allVariables = await Variable.findAll();

  //   if variables is empty bulk create variables
  if (allVariables.length === 0 || allVariables.length !== variables.length) {
    // filter for variables that do not exist
    const filteredVariables = variables.filter((variable) => !allVariables.find((v) => v.dataValues.name === variable.name));
    await Variable.bulkCreate(filteredVariables);
    logger.info('variables created'.rainbow);
  }
};

const createMessageTemplates = async () => {
  const MessageTemplates = [
    {
      messageTemplate: {
        title: 'Welcome_Email',
        description: 'Welcome email to new users',
        emailSubject: 'Welcome to the platform',
        emailBody: 'Hello {{firstName}}, welcome to the platform',
        smsSubject: 'Welcome to the platform',
        smsBody: 'Hello {{firstName}}, welcome to the platform',
        type: 'admin',
      },
      variables: [
        {
          name: 'firstName',
        },
      ],
    },
    {
      messageTemplate: {
        title: 'Reset_Password',
        description: 'Reset password message',
        emailSubject: 'Reset Password',
        emailBody:
          'Dear {{firstName}}, To reset your password, click on this link: http://localhost:3000/reset-password?token={{token}} If you did not request any password resets, then ignore this email.',
        smsSubject: 'Reset Password',
        smsBody:
          'Dear {{firstName}}, To reset your password, click on this link: http://localhost:3000/reset-password?token={{token}} If you did not request any password resets, then ignore this email.',
        type: 'admin',
      },
      variables: [
        {
          name: 'firstName',
        },
        {
          name: 'token',
        },
      ],
    },
    {
      messageTemplate: {
        title: 'Test_Invitation',
        description: 'Test invitation message',
        emailSubject: 'Test Invitation',
        emailBody:
          'Dear {{firstName}}, You have been invited to take a test. Your password is "password1". Click on this link to take the test: http://localhost:3000/take-test?code={{code}}',
        smsSubject: 'Test Invitation',
        smsBody:
          'Dear {{firstName}}, You have been invited to take a test. Your password is "password1". Click on this link to take the test: http://localhost:3000/take-test?code={{code}}',
        type: 'admin',
      },
      variables: [
        {
          name: 'firstName',
        },
        {
          name: 'code',
        },
      ],
    },
  ];

  //   get existing message templates
  const allMessageTemplates = await MessageTemplate.findAll();

  //   if message templates is empty bulk create message templates
  if (allMessageTemplates.length === 0 || allMessageTemplates.length !== MessageTemplates.length) {
    // filter for message templates that do not exist
    const filteredMessageTemplates = MessageTemplates.filter(
      (messageTemplate) => !allMessageTemplates.find((m) => m.dataValues.title === messageTemplate.messageTemplate.title)
    );
    filteredMessageTemplates.forEach(async (messageTemplate) => {
      await createMessageTemplate(messageTemplate);
    });
    logger.info('message templates created'.rainbow);
  }
};

const createUsers = async () => {
  // get role ID
  const adminRole = await Role.findOne({
    where: {
      name: 'admin',
    },
  });

  const userRole = await Role.findOne({
    where: {
      name: 'user',
    },
  });
  const users = [
    {
      firstName: 'admin',
      lastName: 'admin',
      username: 'admin',
      phoneNumber: '12345678',
      email: 'admin@example.com',
      password: 'password1',
      userType: 'admin',
      isEmailVerified: true,
      role: [adminRole.id],
    },
    {
      firstName: 'user',
      lastName: 'user',
      username: 'user',
      phoneNumber: '12345678',
      email: 'user@example.com',
      password: 'password1',
      userType: 'user',
      isEmailVerified: true,
      role: [userRole.id],
    },
  ];

  //   get existing users
  const allUsers = await User.findAll();

  //   if user is empty bulk create users
  if (allUsers.length === 0 || allUsers.length !== users.length) {
    // filter for users that do not exist
    const filteredUsers = users.filter((user) => !allUsers.find((l) => l.dataValues.email === user.email));
    filteredUsers.forEach(async (user) => {
      await createUser(user);
    });
    logger.info('users created'.rainbow);
  }
};

const createPermissions = async () => {
  const permissions = [
    {
      name: 'View Users',
      value: 'users.view',
      groupName: 'User Permissions',
      description: 'Permission to view other users account details',
    },
    {
      name: 'Manage Users',
      value: 'users.manage',
      groupName: 'User Permissions',
      description: 'Permission to create, delete and modify other users account details',
    },
    {
      name: 'Add Users',
      value: 'users.add',
      groupName: 'User Permissions',
      description: 'Permission to add new users',
    },
    {
      name: 'Delete Users',
      value: 'users.delete',
      groupName: 'User Permissions',
      description: 'Permission to delete users',
    },
    {
      name: 'View Permissions',
      value: 'permissions.view',
      groupName: 'Permission Permissions',
      description: 'Permission to view permissions',
    },
    {
      name: 'Manage Permissions',
      value: 'permissions.manage',
      groupName: 'Permission Permissions',
      description: 'Permission to create, delete and modify permissions',
    },
    {
      name: 'View Roles',
      value: 'roles.view',
      groupName: 'Role Permissions',
      description: 'Permission to view roles',
    },
    {
      name: 'Manage Roles',
      value: 'roles.manage',
      groupName: 'Role Permissions',
      description: 'Permission to create, delete and modify roles',
    },
    {
      name: 'View Message Templates',
      value: 'message_templates.view',
      groupName: 'Message Template Permissions',
      description: 'Permission to view message templates',
    },
    {
      name: 'Manage Message Templates',
      value: 'message_templates.manage',
      groupName: 'Message Template Permissions',
      description: 'Permission to create, delete and modify message templates',
    },
    {
      name: 'View Variables',
      value: 'variables.view',
      groupName: 'Variable Permissions',
      description: 'Permission to view variables',
    },
    {
      name: 'Manage Variables',
      value: 'variables.manage',
      groupName: 'Variable Permissions',
      description: 'Permission to create, delete and modify variables',
    },
    {
      name: 'Manage Categories',
      value: 'category.manage',
      groupName: 'Category Permissions',
      description: 'Permission to manage categories',
    },
    {
      name: 'Manage Beneficiaries',
      value: 'beneficiaries.manage',
      groupName: 'Beneficiary Permissions',
      description: 'Permission to manage beneficiaries',
    },
    {
      name: 'View Beneficiaries',
      value: 'beneficiaries.view',
      groupName: 'Beneficiary Permissions',
      description: 'Permission to view beneficiaries',
    },
    // Relief Permissions
    {
      name: 'Manage Reliefs',
      value: 'reliefs.manage',
      groupName: 'Relief Permissions',
      description: 'Permission to manage reliefs',
    },
    {
      name: 'View Reliefs',
      value: 'reliefs.view',
      groupName: 'Relief Permissions',
      description: 'Permission to view reliefs',
    },
  ];

  //   get existing permissions
  const allPermissions = await Permission.findAll();

  //   if permission is empty bulk create permissions
  if (allPermissions.length === 0 || allPermissions.length !== permissions.length) {
    // filter for permissions that do not exist
    const filteredPermissions = permissions.filter(
      (permission) => !allPermissions.find((l) => l.dataValues.value === permission.value)
    );
    // Bulk create permissions
    await Permission.bulkCreate(filteredPermissions);
    logger.info('permissions created'.rainbow);
  }

  // set permissions for roles
  await setAdminPermissions();
  await setUserPermissions();
};

const createCountries = async () => {
  //   get existing countries
  const allCountries = await Country.findAll();

  //   if country is empty bulk create countries
  if (allCountries.length === 0 || allCountries.length !== countries.length) {
    // filter for countries that do not exist
    const filteredCountries = countries.filter((country) => !allCountries.find((l) => l.dataValues.code === country.code));
    // bulk create countries
    await Country.bulkCreate(filteredCountries);
    logger.info('countries created'.rainbow);
  }
};

const createState = [
  // South East
  { countryId: 160, name: 'Abia', region: 'South East' },
  { countryId: 160, name: 'Anambra', region: 'South East' },
  { countryId: 160, name: 'Ebonyi', region: 'South East' },
  { countryId: 160, name: 'Enugu', region: 'South East' },
  { countryId: 160, name: 'Imo', region: 'South East' },

  // South South
  { countryId: 160, name: 'Akwa Ibom', region: 'South South' },
  { countryId: 160, name: 'Bayelsa', region: 'South South' },
  { countryId: 160, name: 'Cross River', region: 'South South' },
  { countryId: 160, name: 'Delta', region: 'South South' },
  { countryId: 160, name: 'Edo', region: 'South South' },
  { countryId: 160, name: 'Rivers', region: 'South South' },

  // South West
  { countryId: 160, name: 'Ekiti', region: 'South West' },
  { countryId: 160, name: 'Lagos', region: 'South West' },
  { countryId: 160, name: 'Ogun', region: 'South West' },
  { countryId: 160, name: 'Ondo', region: 'South West' },
  { countryId: 160, name: 'Osun', region: 'South West' },
  { countryId: 160, name: 'Oyo', region: 'South West' },

  // North Central
  { countryId: 160, name: 'Benue', region: 'North Central' },
  { countryId: 160, name: 'Kogi', region: 'North Central' },
  { countryId: 160, name: 'Kwara', region: 'North Central' },
  { countryId: 160, name: 'Nasarawa', region: 'North Central' },
  { countryId: 160, name: 'Niger', region: 'North Central' },
  { countryId: 160, name: 'Plateau', region: 'North Central' },
  { countryId: 160, name: 'FCT(Abuja)', region: 'North Central' },

  // North East
  { countryId: 160, name: 'Adamawa', region: 'North East' },
  { countryId: 160, name: 'Bauchi', region: 'North East' },
  { countryId: 160, name: 'Borno', region: 'North East' },
  { countryId: 160, name: 'Gombe', region: 'North East' },
  { countryId: 160, name: 'Taraba', region: 'North East' },
  { countryId: 160, name: 'Yobe', region: 'North East' },

  // North West
  { countryId: 160, name: 'Jigawa', region: 'North West' },
  { countryId: 160, name: 'Kaduna', region: 'North West' },
  { countryId: 160, name: 'Kano', region: 'North West' },
  { countryId: 160, name: 'Katsina', region: 'North West' },
  { countryId: 160, name: 'Kebbi', region: 'North West' },
  { countryId: 160, name: 'Sokoto', region: 'North West' },
  { countryId: 160, name: 'Zamfara', region: 'North West' },
];

const createCity = [
  { name: 'Aba North', stateId: 1 },
  { name: 'Aba South', stateId: 1 },
  { name: 'Arochukwu', stateId: 1 },
  { name: 'Bende', stateId: 1 },
  { name: 'Ikwuano', stateId: 1 },
  { name: 'Isiala-Ngwa North', stateId: 1 },
  { name: 'Isiala-Ngwa South', stateId: 1 },
  { name: 'Isuikwato', stateId: 1 },
  { name: 'Obi Nwa', stateId: 1 },
  { name: 'Ohafia', stateId: 1 },
  { name: 'Osisioma', stateId: 1 },
  { name: 'Ngwa', stateId: 1 },
  { name: 'Ugwunagbo', stateId: 1 },
  { name: 'Ukwa East', stateId: 1 },
  { name: 'Ukwa West', stateId: 1 },
  { name: 'Umuahia North', stateId: 1 },
  { name: 'Umuahia South', stateId: 1 },
  { name: 'Umu-Neochi', stateId: 1 },
  { name: 'Demsa', stateId: 2 },
  { name: 'Fufore', stateId: 2 },
  { name: 'Ganaye', stateId: 2 },
  { name: 'Gireri', stateId: 2 },
  { name: 'Gombi', stateId: 2 },
  { name: 'Guyuk', stateId: 2 },
  { name: 'Hong', stateId: 2 },
  { name: 'Jada', stateId: 2 },
  { name: 'Lamurde', stateId: 2 },
  { name: 'Madagali', stateId: 2 },
  { name: 'Maiha', stateId: 2 },
  { name: 'Mayo-Belwa', stateId: 2 },
  { name: 'Michika', stateId: 2 },
  { name: 'Mubi North', stateId: 2 },
  { name: 'Mubi South', stateId: 2 },
  { name: 'Numan', stateId: 2 },
  { name: 'Shelleng', stateId: 2 },
  { name: 'Song', stateId: 2 },
  { name: 'Toungo', stateId: 2 },
  { name: 'Yola North', stateId: 2 },
  { name: 'Yola South', stateId: 2 },
  { name: 'Abak', stateId: 4 },
  { name: 'Eastern Obolo', stateId: 4 },
  { name: 'Eket', stateId: 4 },
  { name: 'Esit Eket', stateId: 4 },
  { name: 'Essien Udim', stateId: 4 },
  { name: 'Etim Ekpo', stateId: 4 },
  { name: 'Etinan', stateId: 4 },
  { name: 'Ibeno', stateId: 4 },
  { name: 'Ibesikpo Asutan', stateId: 4 },
  { name: 'Ibiono Ibom', stateId: 4 },
  { name: 'Ika', stateId: 4 },
  { name: 'Ikono', stateId: 4 },
  { name: 'Ikot Abasi', stateId: 4 },
  { name: 'Ikot Ekpene', stateId: 4 },
  { name: 'Ini', stateId: 4 },
  { name: 'Itu', stateId: 4 },
  { name: 'Mbo', stateId: 4 },
  { name: 'Mkpat Enin', stateId: 4 },
  { name: 'Nsit Atai', stateId: 4 },
  { name: 'Nsit Ibom', stateId: 4 },
  { name: 'Nsit Ubium', stateId: 4 },
  { name: 'Obot Akara', stateId: 4 },
  { name: 'Okobo', stateId: 4 },
  { name: 'Onna', stateId: 4 },
  { name: 'Oron', stateId: 4 },
  { name: 'Oruk Anam', stateId: 4 },
  { name: 'Udung Uko', stateId: 4 },
  { name: 'Ukanafun', stateId: 4 },
  { name: 'Uruan', stateId: 4 },
  { name: 'Urue-Offong/Oruko', stateId: 4 },
  { name: 'Uyo', stateId: 4 },
  { name: 'Aguata', stateId: 3 },
  { name: 'Anambra East', stateId: 3 },
  { name: 'Anambra West', stateId: 3 },
  { name: 'Anaocha', stateId: 3 },
  { name: 'Awka North', stateId: 3 },
  { name: 'Awka South', stateId: 3 },
  { name: 'Ayamelum', stateId: 3 },
  { name: 'Dunukofia', stateId: 3 },
  { name: 'Ekwusigo', stateId: 3 },
  { name: 'Idemili North', stateId: 3 },
  { name: 'Idemili south', stateId: 3 },
  { name: 'Ihiala', stateId: 3 },
  { name: 'Njikoka', stateId: 3 },
  { name: 'Nnewi North', stateId: 3 },
  { name: 'Nnewi South', stateId: 3 },
  { name: 'Ogbaru', stateId: 3 },
  { name: 'Onitsha North', stateId: 3 },
  { name: 'Onitsha South', stateId: 3 },
  { name: 'Orumba North', stateId: 3 },
  { name: 'Orumba South', stateId: 3 },
  { name: 'Oyi', stateId: 3 },
  { name: 'Alkaleri', stateId: 5 },
  { name: 'Bauchi', stateId: 5 },
  { name: 'Bogoro', stateId: 5 },
  { name: 'Damban', stateId: 5 },
  { name: 'Darazo', stateId: 5 },
  { name: 'Dass', stateId: 5 },
  { name: 'Ganjuwa', stateId: 5 },
  { name: 'Giade', stateId: 5 },
  { name: 'Itas/Gadau', stateId: 5 },
  { name: "Jama'are", stateId: 5 },
  { name: 'Katagum', stateId: 5 },
  { name: 'Kirfi', stateId: 5 },
  { name: 'Misau', stateId: 5 },
  { name: 'Ningi', stateId: 5 },
  { name: 'Shira', stateId: 5 },
  { name: 'Tafawa-Balewa', stateId: 5 },
  { name: 'Toro', stateId: 5 },
  { name: 'Warji', stateId: 5 },
  { name: 'Zaki', stateId: 5 },
  { name: 'Brass', stateId: 6 },
  { name: 'Ekeremor', stateId: 6 },
  { name: 'Kolokuma/Opokuma', stateId: 6 },
  { name: 'Nembe', stateId: 6 },
  { name: 'Ogbia', stateId: 6 },
  { name: 'Sagbama', stateId: 6 },
  { name: 'Southern Jaw', stateId: 6 },
  { name: 'Yenegoa', stateId: 6 },
  { name: 'Ado', stateId: 7 },
  { name: 'Agatu', stateId: 7 },
  { name: 'Apa', stateId: 7 },
  { name: 'Buruku', stateId: 7 },
  { name: 'Gboko', stateId: 7 },
  { name: 'Guma', stateId: 7 },
  { name: 'Gwer East', stateId: 7 },
  { name: 'Gwer West', stateId: 7 },
  { name: 'Katsina-Ala', stateId: 7 },
  { name: 'Konshisha', stateId: 7 },
  { name: 'Kwande', stateId: 7 },
  { name: 'Logo', stateId: 7 },
  { name: 'Makurdi', stateId: 7 },
  { name: 'Obi', stateId: 7 },
  { name: 'Ogbadibo', stateId: 7 },
  { name: 'Oju', stateId: 7 },
  { name: 'Okpokwu', stateId: 7 },
  { name: 'Ohimini', stateId: 7 },
  { name: 'Oturkpo', stateId: 7 },
  { name: 'Tarka', stateId: 7 },
  { name: 'Ukum', stateId: 7 },
  { name: 'Ushongo', stateId: 7 },
  { name: 'Vandeikya', stateId: 7 },
  { name: 'Abadam', stateId: 8 },
  { name: 'Askira/Uba', stateId: 8 },
  { name: 'Bama', stateId: 8 },
  { name: 'Bayo', stateId: 8 },
  { name: 'Biu', stateId: 8 },
  { name: 'Chibok', stateId: 8 },
  { name: 'Damboa', stateId: 8 },
  { name: 'Dikwa', stateId: 8 },
  { name: 'Gubio', stateId: 8 },
  { name: 'Guzamala', stateId: 8 },
  { name: 'Gwoza', stateId: 8 },
  { name: 'Hawul', stateId: 8 },
  { name: 'Jere', stateId: 8 },
  { name: 'Kaga', stateId: 8 },
  { name: 'Kala/Balge', stateId: 8 },
  { name: 'Konduga', stateId: 8 },
  { name: 'Kukawa', stateId: 8 },
  { name: 'Kwaya Kusar', stateId: 8 },
  { name: 'Mafa', stateId: 8 },
  { name: 'Magumeri', stateId: 8 },
  { name: 'Maiduguri', stateId: 8 },
  { name: 'Marte', stateId: 8 },
  { name: 'Mobbar', stateId: 8 },
  { name: 'Monguno', stateId: 8 },
  { name: 'Ngala', stateId: 8 },
  { name: 'Nganzai', stateId: 8 },
  { name: 'Shani', stateId: 8 },
  { name: 'Akpabuyo', stateId: 9 },
  { name: 'Odukpani', stateId: 9 },
  { name: 'Akamkpa', stateId: 9 },
  { name: 'Biase', stateId: 9 },
  { name: 'Abi', stateId: 9 },
  { name: 'Ikom', stateId: 9 },
  { name: 'Yarkur', stateId: 9 },
  { name: 'Odubra', stateId: 9 },
  { name: 'Boki', stateId: 9 },
  { name: 'Ogoja', stateId: 9 },
  { name: 'Yala', stateId: 9 },
  { name: 'Obanliku', stateId: 9 },
  { name: 'Obudu', stateId: 9 },
  { name: 'Calabar South', stateId: 9 },
  { name: 'Etung', stateId: 9 },
  { name: 'Bekwara', stateId: 9 },
  { name: 'Bakassi', stateId: 9 },
  { name: 'Calabar Municipality', stateId: 9 },
  { name: 'Oshimili', stateId: 10 },
  { name: 'Aniocha', stateId: 10 },
  { name: 'Aniocha South', stateId: 10 },
  { name: 'Ika South', stateId: 10 },
  { name: 'Ika North-East', stateId: 10 },
  { name: 'Ndokwa West', stateId: 10 },
  { name: 'Ndokwa East', stateId: 10 },
  { name: 'Isoko south', stateId: 10 },
  { name: 'Isoko North', stateId: 10 },
  { name: 'Bomadi', stateId: 10 },
  { name: 'Burutu', stateId: 10 },
  { name: 'Ughelli South', stateId: 10 },
  { name: 'Ughelli North', stateId: 10 },
  { name: 'Ethiope West', stateId: 10 },
  { name: 'Ethiope East', stateId: 10 },
  { name: 'Sapele', stateId: 10 },
  { name: 'Okpe', stateId: 10 },
  { name: 'Warri North', stateId: 10 },
  { name: 'Warri South', stateId: 10 },
  { name: 'Uvwie', stateId: 10 },
  { name: 'Udu', stateId: 10 },
  { name: 'Warri Central', stateId: 10 },
  { name: 'Ukwani', stateId: 10 },
  { name: 'Oshimili North', stateId: 10 },
  { name: 'Patani', stateId: 10 },
  { name: 'Afikpo South', stateId: 11 },
  { name: 'Afikpo North', stateId: 11 },
  { name: 'Onicha', stateId: 11 },
  { name: 'Ohaozara', stateId: 11 },
  { name: 'Abakaliki', stateId: 11 },
  { name: 'Ishielu', stateId: 11 },
  { name: 'lkwo', stateId: 11 },
  { name: 'Ezza', stateId: 11 },
  { name: 'Ezza South', stateId: 11 },
  { name: 'Ohaukwu', stateId: 11 },
  { name: 'Ebonyi', stateId: 11 },
  { name: 'Ivo', stateId: 11 },
  { name: 'Esan North-East', stateId: 13 },
  { name: 'Esan Central', stateId: 13 },
  { name: 'Esan West', stateId: 13 },
  { name: 'Egor', stateId: 13 },
  { name: 'Ukpoba', stateId: 13 },
  { name: 'Central', stateId: 13 },
  { name: 'Etsako Central', stateId: 13 },
  { name: 'Igueben', stateId: 13 },
  { name: 'Oredo', stateId: 13 },
  { name: 'Ovia SouthWest', stateId: 13 },
  { name: 'Ovia South-East', stateId: 13 },
  { name: 'Orhionwon', stateId: 13 },
  { name: 'Uhunmwonde', stateId: 13 },
  { name: 'Etsako East', stateId: 13 },
  { name: 'Esan South-East', stateId: 13 },
  { name: 'Ado', stateId: 14 },
  { name: 'Ekiti-East', stateId: 14 },
  { name: 'Ekiti-West', stateId: 14 },
  { name: 'Emure/Ise/Orun', stateId: 14 },
  { name: 'Ekiti South-West', stateId: 14 },
  { name: 'Ikare', stateId: 14 },
  { name: 'Irepodun', stateId: 14 },
  { name: 'Ijero', stateId: 14 },
  { name: 'Ido/Osi', stateId: 14 },
  { name: 'Oye', stateId: 14 },
  { name: 'Ikole', stateId: 14 },
  { name: 'Moba', stateId: 14 },
  { name: 'Gbonyin', stateId: 14 },
  { name: 'Efon', stateId: 14 },
  { name: 'Ise/Orun', stateId: 14 },
  { name: 'Ilejemeje.', stateId: 14 },
  { name: 'Enugu South', stateId: 12 },
  { name: 'Igbo-Eze South', stateId: 12 },
  { name: 'Enugu North', stateId: 12 },
  { name: 'Nkanu', stateId: 12 },
  { name: 'Udi Agwu', stateId: 12 },
  { name: 'Oji-River', stateId: 12 },
  { name: 'Ezeagu', stateId: 12 },
  { name: 'IgboEze North', stateId: 12 },
  { name: 'Isi-Uzo', stateId: 12 },
  { name: 'Nsukka', stateId: 12 },
  { name: 'Igbo-Ekiti', stateId: 12 },
  { name: 'Uzo-Uwani', stateId: 12 },
  { name: 'Enugu Eas', stateId: 12 },
  { name: 'Aninri', stateId: 12 },
  { name: 'Nkanu East', stateId: 12 },
  { name: 'Udenu', stateId: 12 },
  { name: 'Akko', stateId: 15 },
  { name: 'Balanga', stateId: 15 },
  { name: 'Billiri', stateId: 15 },
  { name: 'Dukku', stateId: 15 },
  { name: 'Kaltungo', stateId: 15 },
  { name: 'Kwami', stateId: 15 },
  { name: 'Shomgom', stateId: 15 },
  { name: 'Funakaye', stateId: 15 },
  { name: 'Gombe', stateId: 15 },
  { name: 'Nafada/Bajoga', stateId: 15 },
  { name: 'Yamaltu/Delta', stateId: 16 },
  { name: 'Aboh-Mbaise', stateId: 16 },
  { name: 'Ahiazu-Mbaise', stateId: 16 },
  { name: 'Ehime-Mbano', stateId: 16 },
  { name: 'Ezinihitte', stateId: 16 },
  { name: 'Ideato North', stateId: 16 },
  { name: 'Ideato South', stateId: 16 },
  { name: 'Ihitte/Uboma', stateId: 16 },
  { name: 'Ikeduru', stateId: 16 },
  { name: 'Isiala Mbano', stateId: 16 },
  { name: 'Isu', stateId: 16 },
  { name: 'Mbaitoli', stateId: 16 },
  { name: 'Mbaitoli', stateId: 16 },
  { name: 'Ngor-Okpala', stateId: 16 },
  { name: 'Njaba', stateId: 16 },
  { name: 'Nwangele', stateId: 16 },
  { name: 'Nkwerre', stateId: 16 },
  { name: 'Obowo', stateId: 16 },
  { name: 'Oguta', stateId: 16 },
  { name: 'Ohaji/Egbema', stateId: 16 },
  { name: 'Okigwe', stateId: 16 },
  { name: 'Orlu', stateId: 16 },
  { name: 'Orsu', stateId: 16 },
  { name: 'Oru East', stateId: 16 },
  { name: 'Oru West', stateId: 16 },
  { name: 'Owerri-Municipal', stateId: 16 },
  { name: 'Owerri North', stateId: 16 },
  { name: 'Owerri West', stateId: 16 },
  { name: 'Auyo', stateId: 17 },
  { name: 'Babura', stateId: 17 },
  { name: 'Birni Kudu', stateId: 17 },
  { name: 'Biriniwa', stateId: 17 },
  { name: 'Buji', stateId: 17 },
  { name: 'Dutse', stateId: 17 },
  { name: 'Gagarawa', stateId: 17 },
  { name: 'Garki', stateId: 17 },
  { name: 'Gumel', stateId: 17 },
  { name: 'Guri', stateId: 17 },
  { name: 'Gwaram', stateId: 17 },
  { name: 'Gwiwa', stateId: 17 },
  { name: 'Hadejia', stateId: 17 },
  { name: 'Jahun', stateId: 17 },
  { name: 'Kafin Hausa', stateId: 17 },
  { name: 'Kaugama Kazaure', stateId: 17 },
  { name: 'Kiri Kasamma', stateId: 17 },
  { name: 'Kiyawa', stateId: 17 },
  { name: 'Maigatari', stateId: 17 },
  { name: 'Malam Madori', stateId: 17 },
  { name: 'Miga', stateId: 17 },
  { name: 'Ringim', stateId: 17 },
  { name: 'Roni', stateId: 17 },
  { name: 'Sule-Tankarkar', stateId: 17 },
  { name: 'Taura', stateId: 17 },
  { name: 'Yankwashi', stateId: 17 },
  { name: 'Birni-Gwari', stateId: 18 },
  { name: 'Chikun', stateId: 18 },
  { name: 'Giwa', stateId: 18 },
  { name: 'Igabi', stateId: 18 },
  { name: 'Ikara', stateId: 18 },
  { name: 'jaba', stateId: 18 },
  { name: "Jema'a", stateId: 18 },
  { name: 'Kachia', stateId: 18 },
  { name: 'Kaduna North', stateId: 18 },
  { name: 'Kaduna South', stateId: 18 },
  { name: 'Kagarko', stateId: 18 },
  { name: 'Kajuru', stateId: 18 },
  { name: 'Kaura', stateId: 18 },
  { name: 'Kauru', stateId: 18 },
  { name: 'Kubau', stateId: 18 },
  { name: 'Kudan', stateId: 18 },
  { name: 'Lere', stateId: 18 },
  { name: 'Makarfi', stateId: 18 },
  { name: 'Sabon-Gari', stateId: 18 },
  { name: 'Sanga', stateId: 18 },
  { name: 'Soba', stateId: 18 },
  { name: 'Zango-Kataf', stateId: 18 },
  { name: 'Zaria', stateId: 18 },
  { name: 'Ajingi', stateId: 19 },
  { name: 'Albasu', stateId: 19 },
  { name: 'Bagwai', stateId: 19 },
  { name: 'Bebeji', stateId: 19 },
  { name: 'Bichi', stateId: 19 },
  { name: 'Bunkure', stateId: 19 },
  { name: 'Dala', stateId: 19 },
  { name: 'Dambatta', stateId: 19 },
  { name: 'Dawakin Kudu', stateId: 19 },
  { name: 'Dawakin Tofa', stateId: 19 },
  { name: 'Doguwa', stateId: 19 },
  { name: 'Fagge', stateId: 19 },
  { name: 'Gabasawa', stateId: 19 },
  { name: 'Garko', stateId: 19 },
  { name: 'Garum', stateId: 19 },
  { name: 'Mallam', stateId: 19 },
  { name: 'Gaya', stateId: 19 },
  { name: 'Gezawa', stateId: 19 },
  { name: 'Gwale', stateId: 19 },
  { name: 'Gwarzo', stateId: 19 },
  { name: 'Kabo', stateId: 19 },
  { name: 'Kano Municipal', stateId: 19 },
  { name: 'Karaye', stateId: 19 },
  { name: 'Kibiya', stateId: 19 },
  { name: 'Kiru', stateId: 19 },
  { name: 'kumbotso', stateId: 19 },
  { name: 'Kunchi', stateId: 19 },
  { name: 'Kura', stateId: 19 },
  { name: 'Madobi', stateId: 19 },
  { name: 'Makoda', stateId: 19 },
  { name: 'Minjibir', stateId: 19 },
  { name: 'Nasarawa', stateId: 19 },
  { name: 'Rano', stateId: 19 },
  { name: 'Rimin Gado', stateId: 19 },
  { name: 'Rogo', stateId: 19 },
  { name: 'Shanono', stateId: 19 },
  { name: 'Sumaila', stateId: 19 },
  { name: 'Takali', stateId: 19 },
  { name: 'Tarauni', stateId: 19 },
  { name: 'Tofa', stateId: 19 },
  { name: 'Tsanyawa', stateId: 19 },
  { name: 'Tudun Wada', stateId: 19 },
  { name: 'Ungogo', stateId: 19 },
  { name: 'Warawa', stateId: 19 },
  { name: 'Wudil', stateId: 19 },
  { name: 'Bakori', stateId: 20 },
  { name: 'Batagarawa', stateId: 20 },
  { name: 'Batsari', stateId: 20 },
  { name: 'Baure', stateId: 20 },
  { name: 'Bindawa', stateId: 20 },
  { name: 'Charanchi', stateId: 20 },
  { name: 'Dandume', stateId: 20 },
  { name: 'Danja', stateId: 20 },
  { name: 'Dan Musa', stateId: 20 },
  { name: 'Daura', stateId: 20 },
  { name: 'Dutsi', stateId: 20 },
  { name: 'Dutsin-Ma', stateId: 20 },
  { name: 'Faskari', stateId: 20 },
  { name: 'Funtua', stateId: 20 },
  { name: 'Ingawa', stateId: 20 },
  { name: 'Jibia', stateId: 20 },
  { name: 'Kafur', stateId: 20 },
  { name: 'Kaita', stateId: 20 },
  { name: 'Kankara', stateId: 20 },
  { name: 'Kankia', stateId: 20 },
  { name: 'Katsina', stateId: 20 },
  { name: 'Kurfi', stateId: 20 },
  { name: 'Kusada', stateId: 20 },
  { name: "Mai'Adua", stateId: 20 },
  { name: 'Malumfashi', stateId: 20 },
  { name: 'Mani', stateId: 20 },
  { name: 'Mashi', stateId: 20 },
  { name: 'Matazuu', stateId: 20 },
  { name: 'Musawa', stateId: 20 },
  { name: 'Rimi', stateId: 20 },
  { name: 'Sabuwa', stateId: 20 },
  { name: 'Safana', stateId: 20 },
  { name: 'Sandamu', stateId: 20 },
  { name: 'Zango', stateId: 20 },
  { name: 'Aleiro', stateId: 21 },
  { name: 'Arewa-Dandi', stateId: 21 },
  { name: 'Argungu', stateId: 21 },
  { name: 'Augie', stateId: 21 },
  { name: 'Bagudo', stateId: 21 },
  { name: 'Birnin Kebbi', stateId: 21 },
  { name: 'Bunza', stateId: 21 },
  { name: 'Dandi', stateId: 21 },
  { name: 'Fakai', stateId: 21 },
  { name: 'Gwandu', stateId: 21 },
  { name: 'Jega', stateId: 21 },
  { name: 'Kalgo', stateId: 21 },
  { name: 'Koko/Besse', stateId: 21 },
  { name: 'Maiyama', stateId: 21 },
  { name: 'Ngaski', stateId: 21 },
  { name: 'Sakaba', stateId: 21 },
  { name: 'Shanga', stateId: 21 },
  { name: 'Suru', stateId: 21 },
  { name: 'Wasagu/Danko', stateId: 21 },
  { name: 'Yauri', stateId: 21 },
  { name: 'Zuru', stateId: 21 },
  { name: 'Adavi', stateId: 22 },
  { name: 'Ajaokuta', stateId: 22 },
  { name: 'Ankpa', stateId: 22 },
  { name: 'Bassa', stateId: 22 },
  { name: 'Dekina', stateId: 22 },
  { name: 'Ibaji', stateId: 22 },
  { name: 'Idah', stateId: 22 },
  { name: 'Igalamela-Odolu', stateId: 22 },
  { name: 'Ijumu', stateId: 22 },
  { name: 'Kabba/Bunu', stateId: 22 },
  { name: 'Kogi', stateId: 22 },
  { name: 'Lokoja', stateId: 22 },
  { name: 'Mopa-Muro', stateId: 22 },
  { name: 'Ofu', stateId: 22 },
  { name: 'Ogori/Mangongo', stateId: 22 },
  { name: 'Okehi', stateId: 22 },
  { name: 'Okene', stateId: 22 },
  { name: 'Olamabolo', stateId: 22 },
  { name: 'Omala', stateId: 22 },
  { name: 'Yagba East', stateId: 22 },
  { name: 'Yagba West', stateId: 22 },
  { name: 'Asa', stateId: 23 },
  { name: 'Baruten', stateId: 23 },
  { name: 'Edu', stateId: 23 },
  { name: 'Ekiti', stateId: 23 },
  { name: 'Ifelodun', stateId: 23 },
  { name: 'Ilorin East', stateId: 23 },
  { name: 'Ilorin West', stateId: 23 },
  { name: 'Irepodun', stateId: 23 },
  { name: 'Isin', stateId: 23 },
  { name: 'Kaiama', stateId: 23 },
  { name: 'Moro', stateId: 23 },
  { name: 'Offa', stateId: 23 },
  { name: 'Oke-Ero', stateId: 23 },
  { name: 'Oyun', stateId: 23 },
  { name: 'Pategi', stateId: 23 },
  { name: 'Agege', stateId: 24 },
  { name: 'Ajeromi-Ifelodun', stateId: 24 },
  { name: 'Alimosho', stateId: 24 },
  { name: 'Amuwo-Odofin', stateId: 24 },
  { name: 'Apapa', stateId: 24 },
  { name: 'Badagry', stateId: 24 },
  { name: 'Epe', stateId: 24 },
  { name: 'Eti-Osa', stateId: 24 },
  { name: 'Ibeju/Lekki', stateId: 24 },
  { name: 'Ifako-Ijaye', stateId: 24 },
  { name: 'Ikeja', stateId: 24 },
  { name: 'Ikorodu', stateId: 24 },
  { name: 'Kosofe', stateId: 24 },
  { name: 'Lagos Island', stateId: 24 },
  { name: 'Lagos Mainland', stateId: 24 },
  { name: 'Mushin', stateId: 24 },
  { name: 'Ojo', stateId: 24 },
  { name: 'Oshodi-Isolo', stateId: 24 },
  { name: 'Shomolu', stateId: 24 },
  { name: 'Surulere', stateId: 24 },
  { name: 'Akwanga', stateId: 25 },
  { name: 'Awe', stateId: 25 },
  { name: 'Doma', stateId: 25 },
  { name: 'Karu', stateId: 25 },
  { name: 'Keana', stateId: 25 },
  { name: 'Keffi', stateId: 25 },
  { name: 'Kokona', stateId: 25 },
  { name: 'Lafia', stateId: 25 },
  { name: 'Nasarawa', stateId: 25 },
  { name: 'Nasarawa-Eggon', stateId: 25 },
  { name: 'Obi', stateId: 25 },
  { name: 'Toto', stateId: 25 },
  { name: 'Wamba', stateId: 25 },
  { name: 'Agaie', stateId: 26 },
  { name: 'Agwara', stateId: 26 },
  { name: 'Bida', stateId: 26 },
  { name: 'Borgu', stateId: 26 },
  { name: 'Bosso', stateId: 26 },
  { name: 'Chanchaga', stateId: 26 },
  { name: 'Edati', stateId: 26 },
  { name: 'Gbako', stateId: 26 },
  { name: 'Gurara', stateId: 26 },
  { name: 'Katcha', stateId: 26 },
  { name: 'Kontagora', stateId: 26 },
  { name: 'Lapai', stateId: 26 },
  { name: 'Lavun', stateId: 26 },
  { name: 'Magama', stateId: 26 },
  { name: 'Mariga', stateId: 26 },
  { name: 'Mashegu', stateId: 26 },
  { name: 'Mokwa', stateId: 26 },
  { name: 'Muya', stateId: 26 },
  { name: 'Pailoro', stateId: 26 },
  { name: 'Rafi', stateId: 26 },
  { name: 'Rijau', stateId: 26 },
  { name: 'Shiroro', stateId: 26 },
  { name: 'Suleja', stateId: 26 },
  { name: 'Tafa', stateId: 26 },
  { name: 'Wushishi', stateId: 26 },
  { name: 'Abeokuta North', stateId: 27 },
  { name: 'Abeokuta South', stateId: 27 },
  { name: 'Ado-Odo/Ota', stateId: 27 },
  { name: 'Egbado North', stateId: 27 },
  { name: 'Egbado South', stateId: 27 },
  { name: 'Ewekoro', stateId: 27 },
  { name: 'Ifo', stateId: 27 },
  { name: 'Ijebu East', stateId: 27 },
  { name: 'Ijebu North', stateId: 27 },
  { name: 'Ijebu North East', stateId: 27 },
  { name: 'Ijebu Ode', stateId: 27 },
  { name: 'Ikenne', stateId: 27 },
  { name: 'Imeko-Afon', stateId: 27 },
  { name: 'Ipokia', stateId: 27 },
  { name: 'Obafemi-Owode', stateId: 27 },
  { name: 'Ogun Waterside', stateId: 27 },
  { name: 'Odeda', stateId: 27 },
  { name: 'Odogbolu', stateId: 27 },
  { name: 'Remo North', stateId: 27 },
  { name: 'Shagamu', stateId: 27 },
  { name: 'Akoko North East', stateId: 28 },
  { name: 'Akoko North West', stateId: 28 },
  { name: 'Akoko South Akure East', stateId: 28 },
  { name: 'Akoko South West', stateId: 28 },
  { name: 'Akure North', stateId: 28 },
  { name: 'Akure South', stateId: 28 },
  { name: 'Ese-Odo', stateId: 28 },
  { name: 'Idanre', stateId: 28 },
  { name: 'Ifedore', stateId: 28 },
  { name: 'Ilaje', stateId: 28 },
  { name: 'Ile-Oluji', stateId: 28 },
  { name: 'Okeigbo', stateId: 28 },
  { name: 'Irele', stateId: 28 },
  { name: 'Odigbo', stateId: 28 },
  { name: 'Okitipupa', stateId: 28 },
  { name: 'Ondo East', stateId: 28 },
  { name: 'Ondo West', stateId: 28 },
  { name: 'Ose', stateId: 28 },
  { name: 'Owo', stateId: 28 },
  { name: 'Aiyedade', stateId: 29 },
  { name: 'Aiyedire', stateId: 29 },
  { name: 'Atakumosa East', stateId: 29 },
  { name: 'Atakumosa West', stateId: 29 },
  { name: 'Boluwaduro', stateId: 29 },
  { name: 'Boripe', stateId: 29 },
  { name: 'Ede North', stateId: 29 },
  { name: 'Ede South', stateId: 29 },
  { name: 'Egbedore', stateId: 29 },
  { name: 'Ejigbo', stateId: 29 },
  { name: 'Ife Central', stateId: 29 },
  { name: 'Ife East', stateId: 29 },
  { name: 'Ife North', stateId: 29 },
  { name: 'Ife South', stateId: 29 },
  { name: 'Ifedayo', stateId: 29 },
  { name: 'Ifelodun', stateId: 29 },
  { name: 'Ila', stateId: 29 },
  { name: 'Ilesha East', stateId: 29 },
  { name: 'Ilesha West', stateId: 29 },
  { name: 'Irepodun', stateId: 29 },
  { name: 'Irewole', stateId: 29 },
  { name: 'Isokan', stateId: 29 },
  { name: 'Iwo', stateId: 29 },
  { name: 'Obokun', stateId: 29 },
  { name: 'Odo-Otin', stateId: 29 },
  { name: 'Ola-Oluwa', stateId: 29 },
  { name: 'Olorunda', stateId: 29 },
  { name: 'Oriade', stateId: 29 },
  { name: 'Orolu', stateId: 29 },
  { name: 'Osogbo', stateId: 29 },
  { name: 'Afijio', stateId: 30 },
  { name: 'Akinyele', stateId: 30 },
  { name: 'Atiba', stateId: 30 },
  { name: 'Atigbo', stateId: 30 },
  { name: 'Egbeda', stateId: 30 },
  { name: 'IbadanCentral', stateId: 30 },
  { name: 'Ibadan North', stateId: 30 },
  { name: 'Ibadan North West', stateId: 30 },
  { name: 'Ibadan South East', stateId: 30 },
  { name: 'Ibadan South West', stateId: 30 },
  { name: 'Ibarapa Central', stateId: 30 },
  { name: 'Ibarapa East', stateId: 30 },
  { name: 'Ibarapa North', stateId: 30 },
  { name: 'Ido', stateId: 30 },
  { name: 'Irepo', stateId: 30 },
  { name: 'Iseyin', stateId: 30 },
  { name: 'Itesiwaju', stateId: 30 },
  { name: 'Iwajowa', stateId: 30 },
  { name: 'Kajola', stateId: 30 },
  { name: 'Lagelu Ogbomosho North', stateId: 30 },
  { name: 'Ogbmosho South', stateId: 30 },
  { name: 'Ogo Oluwa', stateId: 30 },
  { name: 'Olorunsogo', stateId: 30 },
  { name: 'Oluyole', stateId: 30 },
  { name: 'Ona-Ara', stateId: 30 },
  { name: 'Orelope', stateId: 30 },
  { name: 'Ori Ire', stateId: 30 },
  { name: 'Oyo East', stateId: 30 },
  { name: 'Oyo West', stateId: 30 },
  { name: 'Saki East', stateId: 30 },
  { name: 'Saki West', stateId: 30 },
  { name: 'Surulere', stateId: 30 },
  { name: 'Barikin Ladi', stateId: 31 },
  { name: 'Bassa', stateId: 31 },
  { name: 'Bokkos', stateId: 31 },
  { name: 'Jos East', stateId: 31 },
  { name: 'Jos North', stateId: 31 },
  { name: 'Jos South', stateId: 31 },
  { name: 'Kanam', stateId: 31 },
  { name: 'Kanke', stateId: 31 },
  { name: 'Langtang North', stateId: 31 },
  { name: 'Langtang South', stateId: 31 },
  { name: 'Mangu', stateId: 31 },
  { name: 'Mikang', stateId: 31 },
  { name: 'Pankshin', stateId: 31 },
  { name: "Qua'an Pan", stateId: 31 },
  { name: 'Riyom', stateId: 31 },
  { name: 'Shendam', stateId: 31 },
  { name: 'Wase', stateId: 31 },
  { name: 'Abua/Odual', stateId: 32 },
  { name: 'Ahoada East', stateId: 32 },
  { name: 'Ahoada West', stateId: 32 },
  { name: 'Akuku Toru', stateId: 32 },
  { name: 'Andoni', stateId: 32 },
  { name: 'Asari-Toru', stateId: 32 },
  { name: 'Bonny', stateId: 32 },
  { name: 'Degema', stateId: 32 },
  { name: 'Emohua', stateId: 32 },
  { name: 'Eleme', stateId: 32 },
  { name: 'Etche', stateId: 32 },
  { name: 'Gokana', stateId: 32 },
  { name: 'Ikwerre', stateId: 32 },
  { name: 'Khana', stateId: 32 },
  { name: 'Obia/Akpor', stateId: 32 },
  { name: 'Ogba/Egbema/Ndoni', stateId: 32 },
  { name: 'Ogu/Bolo', stateId: 32 },
  { name: 'Okrika', stateId: 32 },
  { name: 'Omumma', stateId: 32 },
  { name: 'Opobo/Nkoro', stateId: 32 },
  { name: 'Oyigbo', stateId: 32 },
  { name: 'Port-Harcourt', stateId: 32 },
  { name: 'Tai', stateId: 32 },
  { name: 'Binji', stateId: 33 },
  { name: 'Bodinga', stateId: 33 },
  { name: 'Dange-shnsi', stateId: 33 },
  { name: 'Gada', stateId: 33 },
  { name: 'Goronyo', stateId: 33 },
  { name: 'Gudu', stateId: 33 },
  { name: 'Gawabawa', stateId: 33 },
  { name: 'Illela', stateId: 33 },
  { name: 'Isa', stateId: 33 },
  { name: 'Kware', stateId: 33 },
  { name: 'kebbe', stateId: 33 },
  { name: 'Rabah', stateId: 33 },
  { name: 'Sabon birni', stateId: 33 },
  { name: 'Shagari', stateId: 33 },
  { name: 'Silame', stateId: 33 },
  { name: 'Sokoto North', stateId: 33 },
  { name: 'Sokoto South', stateId: 33 },
  { name: 'Tambuwal', stateId: 33 },
  { name: 'Tqngaza', stateId: 33 },
  { name: 'Tureta', stateId: 33 },
  { name: 'Wamako', stateId: 33 },
  { name: 'Wurno', stateId: 33 },
  { name: 'Yabo', stateId: 33 },
  { name: 'Ardo-kola', stateId: 34 },
  { name: 'Bali', stateId: 34 },
  { name: 'Donga', stateId: 34 },
  { name: 'Gashaka', stateId: 34 },
  { name: 'Cassol', stateId: 34 },
  { name: 'Ibi', stateId: 34 },
  { name: 'Jalingo', stateId: 34 },
  { name: 'Karin-Lamido', stateId: 34 },
  { name: 'Kurmi', stateId: 34 },
  { name: 'Lau', stateId: 34 },
  { name: 'Sardauna', stateId: 34 },
  { name: 'Takum', stateId: 34 },
  { name: 'Ussa', stateId: 34 },
  { name: 'Wukari', stateId: 34 },
  { name: 'Yorro', stateId: 34 },
  { name: 'Zing', stateId: 34 },
  { name: 'Bade', stateId: 35 },
  { name: 'Bursari', stateId: 35 },
  { name: 'Damaturu', stateId: 35 },
  { name: 'Fika', stateId: 35 },
  { name: 'Fune', stateId: 35 },
  { name: 'Geidam', stateId: 35 },
  { name: 'Gujba', stateId: 35 },
  { name: 'Gulani', stateId: 35 },
  { name: 'Jakusko', stateId: 35 },
  { name: 'Karasuwa', stateId: 35 },
  { name: 'Karawa', stateId: 35 },
  { name: 'Machina', stateId: 35 },
  { name: 'Nangere', stateId: 35 },
  { name: 'Nguru Potiskum', stateId: 35 },
  { name: 'Tarmua', stateId: 35 },
  { name: 'Yunusari', stateId: 35 },
  { name: 'Yusufari', stateId: 35 },
  { name: 'Anka', stateId: 36 },
  { name: 'Bakura', stateId: 36 },
  { name: 'Birnin Magaji', stateId: 36 },
  { name: 'Bukkuyum', stateId: 36 },
  { name: 'Bungudu', stateId: 36 },
  { name: 'Gummi', stateId: 36 },
  { name: 'Gusau', stateId: 36 },
  { name: 'Kaura', stateId: 36 },
  { name: 'Namoda', stateId: 36 },
  { name: 'Maradun', stateId: 36 },
  { name: 'Maru', stateId: 36 },
  { name: 'Shinkafi', stateId: 36 },
  { name: 'Talata Mafara', stateId: 36 },
  { name: 'Tsafe', stateId: 36 },
  { name: 'Zurmi', stateId: 36 },
  { name: 'Gwagwalada', stateId: 37 },
  { name: 'Maitama', stateId: 37 },
  { name: 'Garki', stateId: 37 },
  { name: 'Abuja (Municipal)', stateId: 37 },
  { name: 'Wuse', stateId: 37 },
];

const createRegion = [
  { title: 'North Central', description: 'North Central region of Nigeria', acronym: 'NC' },
  { title: 'North East', description: 'North Eastern region of Nigeria', acronym: 'NE' },
  { title: 'North West', description: 'North Western region of Nigeria', acronym: 'NW' },
  { title: 'South East', description: 'South Eastern region of Nigeria', acronym: 'SE' },
  { title: 'South South', description: 'South Southern region of Nigeria', acronym: 'SS' },
  { title: 'South West', description: 'South Western region of Nigeria', acronym: 'SW' },
];

const createStates = async () => {
  // Fetch only the 'name' fields of existing languages
  const existingStateNames = new Set((await State.findAll({ attributes: ['name'] })).map((state) => state.dataValues.name));
  // Filter out languages that already exist
  const newLanguages = createState.filter((language) => !existingStateNames.has(language.name));
  if (newLanguages.length > 0) {
    // Bulk create languages
    await State.bulkCreate(newLanguages);
    logger.info('states created'.rainbow);
  }
};
const createCities = async () => {
  // Fetch only the 'name' fields of existing languages
  const existingCityNames = new Set((await City.findAll({ attributes: ['name'] })).map((city) => city.dataValues.name));
  // Filter out languages that already exist
  const newCities = createCity.filter((city) => !existingCityNames.has(city.name));
  if (newCities.length > 0) {
    // Bulk create languages
    await City.bulkCreate(newCities);
    logger.info('Cities created'.rainbow);
  }
};

const createRegions = async () => {
  const existingRegionNames = new Set((await Region.findAll({ attributes: ['title'] })).map((region) => region.dataValues.name));
  const newRegions = createRegion.filter((region) => !existingRegionNames.has(region.name));
  if (newRegions.length > 0) {
    await Region.bulkCreate(newRegions);
    logger.info('Regions created'.rainbow);
  }
};

const createBeneficiary = [
  { surname: 'Adebayo', firstName: 'Chukwuemeka', otherName: 'Oluwaseun', dob: '1985-03-15', sex: 'male', occupation: 'Software Engineer', incomeLevel: 'medium', maritalStatus: 'married', householdSize: 4, telephoneNo: '08012345678', bankName: 'GTBank', accountName: 'Chukwuemeka Adebayo', accountNo: '0123456789', stateOfOrigin: 'Lagos', cityOfOrigin: 'Ikeja', stateOfResidence: 'Lagos', cityOfResidence: 'Surulere', relationship: 'self', nidhh: '12345678901', nin: '12345678901', bvn: '12345678901', fullName: 'Chukwuemeka Oluwaseun Adebayo', address: '123 Allen Avenue, Ikeja, Lagos', religion: 'Christianity' },
  { surname: 'Okafor', firstName: 'Amina', otherName: 'Fatima', dob: '1992-07-22', sex: 'female', occupation: 'Teacher', incomeLevel: 'low', maritalStatus: 'single', householdSize: 2, telephoneNo: '08023456789', bankName: 'Access Bank', accountName: 'Amina Okafor', accountNo: '0234567890', stateOfOrigin: 'Anambra', cityOfOrigin: 'Awka', stateOfResidence: 'Abuja', cityOfResidence: 'Garki', relationship: 'self', nidhh: '23456789012', nin: '23456789012', bvn: '23456789012', fullName: 'Amina Fatima Okafor', address: '45 Wuse Road, Garki, Abuja', religion: 'Islam' },
  { surname: 'Ibrahim', firstName: 'Emmanuel', otherName: 'Sunday', dob: '1978-11-08', sex: 'male', occupation: 'Doctor', incomeLevel: 'high', maritalStatus: 'married', householdSize: 5, telephoneNo: '08034567890', bankName: 'First Bank', accountName: 'Emmanuel Ibrahim', accountNo: '0345678901', stateOfOrigin: 'Kano', cityOfOrigin: 'Kano', stateOfResidence: 'Kano', cityOfResidence: 'Nassarawa', relationship: 'self', nidhh: '34567890123', nin: '34567890123', bvn: '34567890123', fullName: 'Emmanuel Sunday Ibrahim', address: '78 Ahmadu Bello Way, Nassarawa, Kano', religion: 'Christianity' },
  { surname: 'Okonkwo', firstName: 'Chioma', otherName: 'Blessing', dob: '1989-05-30', sex: 'female', occupation: 'Lawyer', incomeLevel: 'medium', maritalStatus: 'divorced', householdSize: 2, telephoneNo: '08045678901', bankName: 'Zenith Bank', accountName: 'Chioma Okonkwo', accountNo: '0456789012', stateOfOrigin: 'Imo', cityOfOrigin: 'Owerri', stateOfResidence: 'Lagos', cityOfResidence: 'Victoria Island', relationship: 'self', nidhh: '45678901234', nin: '45678901234', bvn: '45678901234', fullName: 'Chioma Blessing Okonkwo', address: '12 Adeola Odeku Street, Victoria Island, Lagos', religion: 'Christianity' },
  { surname: 'Mohammed', firstName: 'Patience', otherName: 'Grace', dob: '1995-09-14', sex: 'female', occupation: 'Nurse', incomeLevel: 'low', maritalStatus: 'single', householdSize: 1, telephoneNo: '08056789012', bankName: 'UBA', accountName: 'Patience Mohammed', accountNo: '0567890123', stateOfOrigin: 'Kaduna', cityOfOrigin: 'Kaduna', stateOfResidence: 'Kaduna', cityOfResidence: 'Ungwan Rimi', relationship: 'self', nidhh: '56789012345', nin: '56789012345', bvn: '56789012345', fullName: 'Patience Grace Mohammed', address: '34 Independence Way, Ungwan Rimi, Kaduna', religion: 'Christianity' },
  { surname: 'Adekunle', firstName: 'Tunde', otherName: 'Babatunde', dob: '1987-12-05', sex: 'male', occupation: 'Engineer', incomeLevel: 'high', maritalStatus: 'married', householdSize: 3, telephoneNo: '08067890123', bankName: 'Fidelity Bank', accountName: 'Tunde Adekunle', accountNo: '0678901234', stateOfOrigin: 'Ogun', cityOfOrigin: 'Abeokuta', stateOfResidence: 'Lagos', cityOfResidence: 'Lekki', relationship: 'self', nidhh: '67890123456', nin: '67890123456', bvn: '67890123456', fullName: 'Tunde Babatunde Adekunle', address: '56 Admiralty Way, Lekki, Lagos', religion: 'Christianity' },
  { surname: 'Eze', firstName: 'Ngozi', otherName: 'Chiamaka', dob: '1991-04-18', sex: 'female', occupation: 'Accountant', incomeLevel: 'medium', maritalStatus: 'married', householdSize: 3, telephoneNo: '08078901234', bankName: 'GTBank', accountName: 'Ngozi Eze', accountNo: '0789012345', stateOfOrigin: 'Enugu', cityOfOrigin: 'Enugu', stateOfResidence: 'Abuja', cityOfResidence: 'Maitama', relationship: 'self', nidhh: '78901234567', nin: '78901234567', bvn: '78901234567', fullName: 'Ngozi Chiamaka Eze', address: '89 Aminu Kano Crescent, Maitama, Abuja', religion: 'Christianity' },
]
const createBeneficiaries = async () => {
  const existingBeneficiaryNames = new Set((await Beneficiary.findAll({ attributes: ['surname'] })).map((beneficiary) => beneficiary.dataValues.surname));
  const newBeneficiaries = createBeneficiary.filter((beneficiary) => !existingBeneficiaryNames.has(beneficiary.surname));
  if (newBeneficiaries.length > 0) {
    await Beneficiary.bulkCreate(newBeneficiaries);
    logger.info('Beneficiaries created'.rainbow);
  }
};

// always comment it out once you data is sync to prevent unnecessary code running
const initializeDatabase = async () => {
  // await createRoles();
  // await createVariables();
  // await createMessageTemplates();
  // await createUsers();
  // await createPermissions();
  // await createCountries();
  // await createStates();
  // await createCities();
  // await createRegions();
};

module.exports = {
  initializeDatabase,
};
