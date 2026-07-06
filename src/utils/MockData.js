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
const { Module } = require('../models/module.model');
const { Department } = require('../models/department.model');
const { Organisation } = require('../models/organisation.model');
const { Currency } = require('../models/currency.model');

// Make sure all models are imported in the association file
const { Department: DepartmentModel, Organisation: OrganisationModel } = require('../models/index');
const { ReliefSponsor } = require('../models/reliefSponsor.model');
const { PublicConstant } = require('../models/public.model');

const setAdminPermissions = async () => {
  try {
    logger.info('  → Looking for admin role...'.cyan);
    const adminRole = await Role.findOne({ where: { name: 'admin' } });
    if (!adminRole) {
      logger.warn('  ⚠ Admin role not found, skipping admin permissions setup'.yellow);
      return;
    }
    logger.info(`  ✓ Found admin role (ID: ${adminRole.id})`.green);

    logger.info('  → Fetching all permissions...'.cyan);
    const adminPermissions = await Permission.findAll();
    logger.info(`  ✓ Found ${adminPermissions.length} permissions`.green);

    if (adminPermissions.length > 0) {
      logger.info('  → Setting permissions for admin role...'.cyan);
      await adminRole.setPermissions(adminPermissions);
      logger.info('  ✓ Admin permissions set successfully'.green);
    } else {
      logger.warn('  ⚠ No permissions found to assign to admin role'.yellow);
    }
  } catch (error) {
    logger.error('  ❌ Error setting admin permissions:'.red);
    logger.error('    Message:'.yellow, error?.message || error?.toString() || 'Unknown error');
    logger.error('    Name:'.yellow, error?.name);
    if (error?.stack) logger.error('    Stack:'.yellow, error.stack);
    throw error;
  }
};

const setUserPermissions = async () => {
  try {
    logger.info('  → Looking for user role...'.cyan);
    const userRole = await Role.findOne({ where: { name: 'user' } });
    if (!userRole) {
      logger.warn('  ⚠ User role not found, skipping user permissions setup'.yellow);
      return;
    }
    logger.info(`  ✓ Found user role (ID: ${userRole.id})`.green);

    const permissionsValue = ['users.view', 'users.manage'];
    logger.info(`  → Fetching permissions: ${permissionsValue.join(', ')}...`.cyan);
    const userPermissions = await Permission.findAll({ where: { value: permissionsValue } });
    logger.info(`  ✓ Found ${userPermissions.length} user permissions`.green);

    if (userPermissions.length > 0) {
      logger.info('  → Setting permissions for user role...'.cyan);
      await userRole.setPermissions(userPermissions);
      logger.info('  ✓ User permissions set successfully'.green);
    } else {
      logger.warn('  ⚠ No user permissions found to assign'.yellow);
    }
  } catch (error) {
    logger.error('  ❌ Error setting user permissions:'.red);
    logger.error('    Message:'.yellow, error?.message || error?.toString() || 'Unknown error');
    logger.error('    Name:'.yellow, error?.name);
    if (error?.stack) logger.error('    Stack:'.yellow, error.stack);
    throw error;
  }
};

const setOrganisationPermissions = async () => {
  try {
    const orgManagerRole = await Role.findOne({ where: { name: 'organisation_manager' } });
    if (!orgManagerRole) {
      logger.warn('Organisation manager role not found, skipping organisation permissions setup'.yellow);
      return;
    }
    const permissionsValue = [
      'users.view',
      'users.manage',
      'organisations.view',
      'organisations.manage',
      'roles.view',
      'roles.manage',
      'reliefs.view',
      'reliefs.manage',
      'view_relief_settings',
      'manage_relief_settings',
      'manage_relief_members',
      'reliefs.approve',
      'reliefs.suspend',
      'reliefs.review_expansion',
      'payments.approve',
      'payments.schedule_approve',
      'payments.view_approve',
      'payments.generate_report',
      'payments.view_scheduler',
      'payments.initiate',
      'payments.accountant_review',
      'payments.auditor_review',
      'payments.ncto_review',
      'payments.approve_payment',
      'payments.reject_payment',
      'payments.view_payment',
      'beneficiaries.view',
      'beneficiaries.manage',
      'beneficiaries.approve',
      'beneficiaries.suspend',
      'beneficiaries.review_expansion',
      'beneficiaries.approve_payment',
      'beneficiaries.reject_payment',
      'beneficiaries.view_payment',
      'beneficiaries.view_scheduler',
    ];
    const orgPermissions = await Permission.findAll({ where: { value: permissionsValue } });
    if (orgPermissions.length > 0) {
      await orgManagerRole.setPermissions(orgPermissions);
      logger.info('Organisation manager permissions set'.green);
    } else {
      logger.warn('No organisation permissions found to assign'.yellow);
    }
  } catch (error) {
    logger.error('Error setting organisation permissions:'.red, error?.message || error?.toString() || 'Unknown error');
    throw error;
  }
};

const setReliefPermissions = async () => {
  try {
    const viewerRole = await Role.findOne({ where: { name: 'relief_viewer' } });
    if (viewerRole) {
      const viewerPermissions = await Permission.findAll({
        where: {
          value: ['reliefs.view', 'view_relief_settings']
        }
      });
      if (viewerPermissions.length > 0) {
        await viewerRole.setPermissions(viewerPermissions);
        logger.info('Relief viewer permissions set'.green);
      } else {
        logger.warn('No relief viewer permissions found to assign'.yellow);
      }
    } else {
      logger.warn('Relief viewer role not found, skipping viewer permissions setup'.yellow);
    }

    const managerRole = await Role.findOne({ where: { name: 'relief_manager' } });
    if (managerRole) {
      const managerPermissions = await Permission.findAll({
        where: {
          value: [
            'reliefs.view',
            'reliefs.manage',
            'view_relief_settings',
            'manage_relief_settings',
            'manage_relief_members',
            'reliefs.approve',
            'reliefs.suspend',
            'reliefs.review_expansion',
            'payments.approve',
            'payments.schedule_approve',
            'payments.view_approve',
            'payments.generate_report',
            'payments.view_scheduler',
            'payments.initiate',
            'payments.accountant_review',
            'payments.auditor_review',
            'payments.ncto_review',
            'payments.approve_payment',
            'payments.reject_payment',
            'payments.view_payment',
          ],
        },
      });
      if (managerPermissions.length > 0) {
        await managerRole.setPermissions(managerPermissions);
        logger.info('Relief manager permissions set'.green);
      } else {
        logger.warn('No relief manager permissions found to assign'.yellow);
      }
    } else {
      logger.warn('Relief manager role not found, skipping manager permissions setup'.yellow);
    }
  } catch (error) {
    logger.error('Error setting relief permissions:'.red, error?.message || error?.toString() || 'Unknown error');
    throw error;
  }
};

const createRoles = async () => {
  try {
    // create roles
    const roles = [
      {
        name: 'user',
        description: 'all users',
        isSystem: true,
        type: 'system',
      },
      {
        name: 'admin',
        description: 'system admin with access to all features',
        isSystem: true,
        type: 'system',
      },
      {
        name: 'relief_viewer',
        description: 'Read-only access to specific relief',
        isSystem: true,
        type: 'system',
      },
      {
        name: 'relief_manager',
        description: 'Full management access to specific relief',
        isSystem: true,
        type: 'system',
      },
      {
        name: 'organisation_manager',
        description: 'Full management access to specific organisation',
        isSystem: true,
        type: 'system',

      },
    ];

    //   get existing roles
    const allRoles = await Role.findAll();
    logger.info(`Found ${allRoles.length} existing roles`.cyan);

    //   if role is empty bulk create roles
    if (allRoles.length === 0 || allRoles.length !== roles.length) {
      // filter for roles that do not exist
      const filteredRoles = roles.filter((role) => !allRoles.find((r) => r.dataValues.name === role.name));
      logger.info(`Need to create ${filteredRoles.length} new roles`.cyan);

      if (filteredRoles.length > 0) {
        await Role.bulkCreate(filteredRoles);
        logger.info(`✓ Created ${filteredRoles.length} new roles: ${filteredRoles.map(r => r.name).join(', ')}`.rainbow);
      } else {
        logger.info('All roles already exist, skipping creation'.green);
      }
    } else {
      logger.info('All roles already exist, skipping creation'.green);
    }
  } catch (error) {
    logger.error('❌ Error in createRoles:'.red, error?.message || error?.toString() || 'Unknown error');
    if (error?.stack) {
      logger.error('Stack trace:'.yellow, error.stack);
    }
    throw error;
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
    {
      name: 'verificationEmailUrl',
    },
    {
      name: 'email',
    },
    {
      name: 'setupUrl',
    },
    {
      name: 'reliefTitle',
    },
    {
      name: 'reason',
    },
    {
      name: 'approverUrl',
    },
    {
      name: 'expansionUrl',
    },
    {
      name: 'schedulerTitle',
    },
    {
      name: 'verdict',
    },
    {
      name: 'total',
    },
    {
      name: 'new',
    },
    {
      name: 'existing',
    },
    {
      name: 'error',
    },
    {
      name: 'roleName',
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
        emailSubject: 'Welcome to the platform!',
        emailBody: 'Dear {{firstName}},\n\nWelcome to the platform! We are excited to have you on board.',
        smsSubject: 'Welcome to the platform',
        smsBody: 'Hello {{firstName}}, welcome to the platform!',
        type: 'admin',
      },
      variables: [{ name: 'firstName' }],
    },
    {
      messageTemplate: {
        title: 'Reset_Password',
        description: 'Reset password message',
        emailSubject: 'Reset your password',
        emailBody: 'Dear {{firstName}},\n\nTo reset your password, click on this link: http://link-to-app/reset-password?token={{token}}',
        smsSubject: 'Reset Password',
        smsBody: 'Dear {{firstName}}, your reset token is {{token}}',
        type: 'admin',
      },
      variables: [{ name: 'firstName' }, { name: 'token' }],
    },
    {
      messageTemplate: {
        title: 'Verification_Email',
        description: 'Sent to verify a new user\'s email address',
        emailSubject: 'Verify your email',
        emailBody: 'Dear user,\n\nTo verify your email, click on this link: {{verificationEmailUrl}}',
        smsSubject: 'Email Verification',
        smsBody: 'Verify your email at the link provided.',
        type: 'admin',
      },
      variables: [{ name: 'verificationEmailUrl' }],
    },
    {
      messageTemplate: {
        title: 'Login_Token',
        description: 'Sent when a user requests a login token (OTP)',
        emailSubject: 'Your Login Token',
        emailBody: 'Hello {{firstName}},\n\nYour login token is: {{token}}',
        smsSubject: 'Login Token',
        smsBody: 'Your login token is: {{token}}',
        type: 'admin',
      },
      variables: [{ name: 'firstName' }, { name: 'token' }],
    },
    {
      messageTemplate: {
        title: 'Account_Setup',
        description: 'Sent when a new organisation account is created',
        emailSubject: 'Your Organisation Account',
        emailBody: 'An organisation account has been created for you. Email: {{email}}\n\nTo complete your setup, click here: {{setupUrl}}',
        smsSubject: 'Account Setup',
        smsBody: 'An organisation account has been created for you.',
        type: 'admin',
      },
      variables: [{ name: 'email' }, { name: 'setupUrl' }],
    },
    {
      messageTemplate: {
        title: 'Relief_Intervention_Review',
        description: 'Sent to managers when a new relief intervention needs review',
        emailSubject: 'New Relief Intervention Pending Approval',
        emailBody: 'Dear {{firstName}},\n\nA new relief intervention "{{reliefTitle}}" is pending your review.',
        smsSubject: 'New Relief Review',
        smsBody: 'New relief intervention "{{reliefTitle}}" pending your review.',
        type: 'admin',
      },
      variables: [{ name: 'firstName' }, { name: 'reliefTitle' }],
    },
    {
      messageTemplate: {
        title: 'Payment_Approval_Requested',
        description: 'Sent to managers when a payment request needs approval',
        emailSubject: 'Payment Approval Requested',
        emailBody: 'Dear {{firstName}},\n\nPayment approval requested for "{{reliefTitle}}". Reason: {{reason}}',
        smsSubject: 'Payment Approval',
        smsBody: 'Payment approval requested for "{{reliefTitle}}".',
        type: 'admin',
      },
      variables: [{ name: 'firstName' }, { name: 'reliefTitle' }, { name: 'reason' }],
    },
    {
      messageTemplate: {
        title: 'Intervention_Approved',
        description: 'Sent when a relief intervention is approved',
        emailSubject: 'Relief Intervention Approved',
        emailBody: 'Dear {{firstName}},\n\nGreat news! The relief intervention "{{reliefTitle}}" has been approved.',
        smsSubject: 'Intervention Approved',
        smsBody: 'Relief intervention "{{reliefTitle}}" approved.',
        type: 'admin',
      },
      variables: [{ name: 'firstName' }, { name: 'reliefTitle' }],
    },
    {
      messageTemplate: {
        title: 'Payment_Approved',
        description: 'Sent when a payment request is approved',
        emailSubject: 'Payment Request Approved',
        emailBody: 'Dear {{firstName}},\n\nThe payment request for "{{reliefTitle}}" has been approved.',
        smsSubject: 'Payment Approved',
        smsBody: 'Payment request for "{{reliefTitle}}" approved.',
        type: 'admin',
      },
      variables: [{ name: 'firstName' }, { name: 'reliefTitle' }],
    },
    {
      messageTemplate: {
        title: 'Expansion_Request_Submitted',
        description: 'Sent to managers when a new relief expansion needs review',
        emailSubject: 'New Expansion Request Pending Approval',
        emailBody: 'Dear {{firstName}},\n\nA new expansion request for the relief intervention "{{reliefTitle}}" is pending your review. You can view the details here: {{approverUrl}}',
        smsSubject: 'New Expansion Review',
        smsBody: 'New expansion request for "{{reliefTitle}}" pending review.',
        type: 'admin',
      },
      variables: [{ name: 'firstName' }, { name: 'reliefTitle' }, { name: 'approverUrl' }],
    },
    {
      messageTemplate: {
        title: 'Expansion_Request_Approved',
        description: 'Sent when a relief expansion request is approved',
        emailSubject: 'Expansion Request Approved',
        emailBody: 'Dear {{firstName}},\n\nGreat news! The expansion request for the relief intervention "{{reliefTitle}}" has been successfully approved. You can view the updated details here: {{expansionUrl}}',
        smsSubject: 'Expansion Approved',
        smsBody: 'Expansion request for "{{reliefTitle}}" approved.',
        type: 'admin',
      },
      variables: [{ name: 'firstName' }, { name: 'reliefTitle' }, { name: 'expansionUrl' }],
    },
    {
      messageTemplate: {
        title: 'Expansion_Request_Rejected',
        description: 'Sent when a relief expansion request is rejected',
        emailSubject: 'Expansion Request Update',
        emailBody: 'Dear {{firstName}},\n\nWe regret to inform you that your expansion request for the relief intervention "{{reliefTitle}}" has been rejected.\n\nReason: {{reason}}\n\nYou can view the request details here: {{expansionUrl}}',
        smsSubject: 'Expansion Update',
        smsBody: 'Your expansion request for "{{reliefTitle}}" was rejected.',
        type: 'admin',
      },
      variables: [{ name: 'firstName' }, { name: 'reliefTitle' }, { name: 'reason' }, { name: 'expansionUrl' }],
    },
    {
      messageTemplate: {
        title: 'Relief_Suspended',
        description: 'Sent to managers when a relief intervention is suspended',
        emailSubject: 'Relief Intervention Suspended',
        emailBody: 'Dear {{firstName}},\n\nThe relief intervention "{{reliefTitle}}" has been suspended. Reason: {{reason}}',
        smsSubject: 'Relief Suspended',
        smsBody: 'Relief intervention "{{reliefTitle}}" suspended.',
        type: 'admin',
      },
      variables: [{ name: 'firstName' }, { name: 'reliefTitle' }, { name: 'reason' }],
    },
    {
      messageTemplate: {
        title: 'Relief_Org_Approved',
        description: 'Sent to NCTO admins when a relief is approved at organization level',
        emailSubject: 'Relief Pending NCTO Review',
        emailBody: 'Dear {{firstName}},\n\nThe relief intervention "{{reliefTitle}}" has been approved by the organization and is now pending your review.',
        smsSubject: 'Relief Pending NCTO Review',
        smsBody: 'Relief "{{reliefTitle}}" pending NCTO review.',
        type: 'admin',
      },
      variables: [{ name: 'firstName' }, { name: 'reliefTitle' }],
    },
    {
      messageTemplate: {
        title: 'Relief_NCTO_Verdict',
        description: 'Sent to managers when NCTO provides a verdict on a relief',
        emailSubject: 'Relief Intervention NCTO Review Update',
        emailBody: 'Dear {{firstName}},\n\nNCTO Admin has {{verdict}} the relief intervention "{{reliefTitle}}".\n\nReason: {{reason}}',
        smsSubject: 'Relief NCTO Update',
        smsBody: 'Relief "{{reliefTitle}}" NCTO verdict: {{verdict}}.',
        type: 'admin',
      },
      variables: [{ name: 'firstName' }, { name: 'reliefTitle' }, { name: 'verdict' }, { name: 'reason' }],
    },
    {
      messageTemplate: {
        title: 'Payment_Scheduler_Initiated',
        description: 'Sent to managers when a payment scheduler is initiated',
        emailSubject: 'Payment Scheduler Initiated',
        emailBody: 'Dear {{firstName}},\n\nA new payment scheduler "{{schedulerTitle}}" has been initiated and is currently being prepared.',
        smsSubject: 'Scheduler Initiated',
        smsBody: 'Payment scheduler "{{schedulerTitle}}" initiated.',
        type: 'admin',
      },
      variables: [{ name: 'firstName' }, { name: 'schedulerTitle' }],
    },
    {
      messageTemplate: {
        title: 'Payment_Scheduler_Submitted',
        description: 'Sent to managers when a payment scheduler is submitted',
        emailSubject: 'Payment Scheduler Submitted for Review',
        emailBody: 'Dear {{firstName}},\n\nA new payment scheduler "{{schedulerTitle}}" has been submitted for review.',
        smsSubject: 'Scheduler Submitted',
        smsBody: 'Payment scheduler "{{schedulerTitle}}" submitted.',
        type: 'admin',
      },
      variables: [{ name: 'firstName' }, { name: 'schedulerTitle' }],
    },
    {
      messageTemplate: {
        title: 'Payment_Scheduler_Reviewed',
        description: 'Sent to the creator when a payment scheduler is reviewed',
        emailSubject: 'Payment Scheduler Review Update',
        emailBody: 'Dear {{firstName}},\n\nYour payment scheduler "{{schedulerTitle}}" has been {{verdict}}.',
        smsSubject: 'Scheduler Reviewed',
        smsBody: 'Payment scheduler "{{schedulerTitle}}" {{verdict}}.',
        type: 'admin',
      },
      variables: [{ name: 'firstName' }, { name: 'schedulerTitle' }, { name: 'verdict' }],
    },
    {
      messageTemplate: {
        title: 'Payment_Approval_Verdict',
        description: 'Sent to the requester when a payment approval request is reviewed',
        emailSubject: 'Payment Approval Request Update',
        emailBody: 'Dear {{firstName}},\n\nYour payment approval request for "{{reliefTitle}}" has been {{verdict}}.\n\nReason: {{reason}}',
        smsSubject: 'Payment Approval Update',
        smsBody: 'Payment approval for "{{reliefTitle}}" {{verdict}}.',
        type: 'admin',
      },
      variables: [{ name: 'firstName' }, { name: 'reliefTitle' }, { name: 'verdict' }, { name: 'reason' }],
    },
    {
      messageTemplate: {
        title: 'Beneficiary_Upload_Completed',
        description: 'Sent when beneficiary upload job completes successfully',
        emailSubject: 'Beneficiary Upload Completed',
        emailBody: 'Dear {{firstName}},\n\nThe beneficiary upload for "{{reliefTitle}}" has been completed successfully.\n\nTotal Records: {{total}}\nNew Beneficiaries: {{new}}\nExisting Beneficiaries: {{existing}}',
        smsSubject: 'Upload Completed',
        smsBody: 'Beneficiary upload for "{{reliefTitle}}" completed successfully.',
        type: 'admin',
      },
      variables: [{ name: 'firstName' }, { name: 'reliefTitle' }, { name: 'total' }, { name: 'new' }, { name: 'existing' }],
    },
    {
      messageTemplate: {
        title: 'Beneficiary_Upload_Failed',
        description: 'Sent when beneficiary upload job fails',
        emailSubject: 'Beneficiary Upload Failed',
        emailBody: 'Dear {{firstName}},\n\nWe were unable to process the beneficiary upload for "{{reliefTitle}}".\n\nError: {{error}}',
        smsSubject: 'Upload Failed',
        smsBody: 'Beneficiary upload for "{{reliefTitle}}" failed.',
        type: 'admin',
      },
      variables: [{ name: 'firstName' }, { name: 'reliefTitle' }, { name: 'error' }],
    },
    {
      messageTemplate: {
        title: 'Relief_Member_Added',
        description: 'Sent when a user is added to a relief intervention',
        emailSubject: 'Added to Relief Intervention',
        emailBody: 'Dear {{firstName}},\n\nYou have been added to the relief intervention "{{reliefTitle}}" as a {{roleName}}.',
        smsSubject: 'Added to Relief',
        smsBody: 'You have been added to "{{reliefTitle}}" as a {{roleName}}.',
        type: 'admin',
      },
      variables: [{ name: 'firstName' }, { name: 'reliefTitle' }, { name: 'roleName' }],
    },
    {
      messageTemplate: {
        title: 'Relief_Ready_For_Payment',
        description: 'Sent when relief is fully approved and ready for payment',
        emailSubject: 'Relief Ready for Payment',
        emailBody: 'Dear {{firstName}},\n\nThe relief intervention "{{reliefTitle}}" is now fully approved and ready for payment initiation.',
        smsSubject: 'Relief Ready for Payment',
        smsBody: 'Relief "{{reliefTitle}}" is ready for payment.',
        type: 'admin',
      },
      variables: [{ name: 'firstName' }, { name: 'reliefTitle' }],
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
    for (const messageTemplate of filteredMessageTemplates) {
      await createMessageTemplate(messageTemplate);
    }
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
  try {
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
      // Intervention-specific permissions
      {
        name: 'Manage Relief Members',
        value: 'manage_relief_members',
        groupName: 'Intervention Permissions',
        description: 'Permission to manage members within an intervention',
      },
      {
        name: 'View Relief Settings',
        value: 'view_relief_settings',
        groupName: 'Intervention Permissions',
        description: 'Permission to view settings within an intervention',
      },
      {
        name: 'Manage Relief Settings',
        value: 'manage_relief_settings',
        groupName: 'Intervention Permissions',
        description: 'Permission to manage settings within an intervention',
      },
      {
        name: 'View Organisations',
        value: 'organisations.view',
        groupName: 'Organisation Permissions',
        description: 'Permission to view organisations',
      },
      {
        name: 'Manage Organisations',
        value: 'organisations.manage',
        groupName: 'Organisation Permissions',
        description: 'Permission to create, delete and modify organisations',
      },
      // New Granular Notification/Action Permissions
      {
        name: 'Approve Reliefs',
        value: 'reliefs.approve',
        groupName: 'Relief Permissions',
        description: 'Permission to approve or reject relief intervention submissions',
        isRelief: true,
      },
      {
        name: 'Suspend Reliefs',
        value: 'reliefs.suspend',
        groupName: 'Relief Permissions',
        description: 'Permission to suspend relief interventions',
        isRelief: true,
      },
      {
        name: 'Review Expansion',
        value: 'reliefs.review_expansion',
        groupName: 'Relief Permissions',
        description: 'Permission to review and approve/reject expansion requests',
        isRelief: true,
      },
      {
        name: 'NCTO Review',
        value: 'reliefs.ncto_review',
        groupName: 'Relief Permissions',
        description: 'Permission for NCTO-level review of organization-approved reliefs',
      },
      {
        name: 'Approve Payments',
        value: 'payments.approve',
        groupName: 'Payment Permissions',
        description: 'Permission to approve or reject individual payment approval requests',
        isRelief: true,
      },
      {
        name: 'Approve Payment Schedule',
        value: 'payments.schedule_approve',
        groupName: 'Payment Permissions',
        description: 'Permission to review and approve/reject payment schedulers',
        isRelief: true,
      },
      {
        name: 'Accountant Review',
        value: 'payments.accountant_review',
        groupName: 'Payment Permissions',
        description: 'Permission to perform an accountant review on a payment scheduler',
        isRelief: true,
      },
      {
        name: 'Auditor Review',
        value: 'payments.auditor_review',
        groupName: 'Payment Permissions',
        description: 'Permission to perform an auditor review on a payment scheduler',
        isRelief: true,
      },
      {
        name: 'Initiate Payment',
        value: 'payments.initiate',
        groupName: 'Payment Permission',
        description: 'Permission to initiate payments for a relief scheduler',
        isRelief: true,
      },
      {
        name: 'View Approve Payments',
        value: 'payments.view_approve',
        groupName: 'Payment Permissions',
        description: 'Permission to view payment approvals',
        isRelief: true,
      },
      {
        name: 'Generate Payment Report',
        value: 'payments.generate_report',
        groupName: 'Payment Permissions',
        description: 'Permission to generate a payment report',
        isRelief: true,
      },
      {
        name: 'View Payment Schduler',
        value: 'payments.view_scheduler',
        groupName: 'Payment Permissions',
        description: 'Permission to view payment schedulers',
        isRelief: true,
      },
    ];

    //   get existing permissions
    const allPermissions = await Permission.findAll();
    logger.info(`Found ${allPermissions.length} existing permissions`.cyan);

    //   if permission is empty bulk create permissions
    if (allPermissions.length === 0 || allPermissions.length !== permissions.length) {
      // filter for permissions that do not exist
      const filteredPermissions = permissions.filter(
        (permission) => !allPermissions.find((l) => l.dataValues.value === permission.value)
      );
      logger.info(`Need to create ${filteredPermissions.length} new permissions`.cyan);

      // Bulk create permissions
      if (filteredPermissions.length > 0) {
        await Permission.bulkCreate(filteredPermissions);
        logger.info(`✓ Created ${filteredPermissions.length} new permissions`.rainbow);
      } else {
        logger.info('All permissions already exist, skipping creation'.green);
      }
    } else {
      logger.info('All permissions already exist, skipping creation'.green);
    }

    // set permissions for roles
    logger.info('Setting permissions for roles...'.cyan);
    try {
      await setAdminPermissions();
    } catch (error) {
      logger.error('Failed to set admin permissions:'.red, error?.message || error?.toString() || 'Unknown error');
      if (error?.stack) logger.error('Stack:'.yellow, error.stack);
      // Don't throw - continue with other permission settings
    }

    try {
      await setUserPermissions();
    } catch (error) {
      logger.error('Failed to set user permissions:'.red, error?.message || error?.toString() || 'Unknown error');
      if (error?.stack) logger.error('Stack:'.yellow, error.stack);
      // Don't throw - continue with other permission settings
    }

    try {
      await setReliefPermissions();
    } catch (error) {
      logger.error('Failed to set relief permissions:'.red, error?.message || error?.toString() || 'Unknown error');
      if (error?.stack) logger.error('Stack:'.yellow, error.stack);
      // Don't throw - continue with other permission settings
    }

    try {
      await setOrganisationPermissions();
    } catch (error) {
      logger.error('Failed to set organisation permissions:'.red, error?.message || error?.toString() || 'Unknown error');
      if (error?.stack) logger.error('Stack:'.yellow, error.stack);
      // Don't throw - continue with other permission settings
    }
  } catch (error) {
    logger.error('❌ Error in createPermissions:'.red, error?.message || error?.toString() || 'Unknown error');
    if (error?.stack) {
      logger.error('Stack trace:'.yellow, error.stack);
    }
    throw error;
  }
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
  { countryId: 160, name: 'Abia', region: 'South East', code: 'AB' },
  { countryId: 160, name: 'Anambra', region: 'South East', code: 'AN' },
  { countryId: 160, name: 'Ebonyi', region: 'South East', code: 'EB' },
  { countryId: 160, name: 'Enugu', region: 'South East', code: 'EN' },
  { countryId: 160, name: 'Imo', region: 'South East', code: 'IM' },

  // South South
  { countryId: 160, name: 'Akwa Ibom', region: 'South South', code: 'AK' },
  { countryId: 160, name: 'Bayelsa', region: 'South South', code: 'BY' },
  { countryId: 160, name: 'Cross River', region: 'South South', code: 'CR' },
  { countryId: 160, name: 'Delta', region: 'South South', code: 'DE' },
  { countryId: 160, name: 'Edo', region: 'South South', code: 'ED' },
  { countryId: 160, name: 'Rivers', region: 'South South', code: 'RI' },

  // South West
  { countryId: 160, name: 'Ekiti', region: 'South West', code: 'EK' },
  { countryId: 160, name: 'Lagos', region: 'South West', code: 'LA' },
  { countryId: 160, name: 'Ogun', region: 'South West', code: 'OG' },
  { countryId: 160, name: 'Ondo', region: 'South West', code: 'ON' },
  { countryId: 160, name: 'Osun', region: 'South West', code: 'OS' },
  { countryId: 160, name: 'Oyo', region: 'South West', code: 'OY' },

  // North Central
  { countryId: 160, name: 'Benue', region: 'North Central', code: 'BE' },
  { countryId: 160, name: 'Kogi', region: 'North Central', code: 'KO' },
  { countryId: 160, name: 'Kwara', region: 'North Central', code: 'KW' },
  { countryId: 160, name: 'Nasarawa', region: 'North Central', code: 'NA' },
  { countryId: 160, name: 'Niger', region: 'North Central', code: 'NI' },
  { countryId: 160, name: 'Plateau', region: 'North Central', code: 'PL' },
  { countryId: 160, name: 'FCT (Abuja)', region: 'North Central', code: 'FC' },

  // North East
  { countryId: 160, name: 'Adamawa', region: 'North East', code: 'AD' },
  { countryId: 160, name: 'Bauchi', region: 'North East', code: 'BA' },
  { countryId: 160, name: 'Borno', region: 'North East', code: 'BO' },
  { countryId: 160, name: 'Gombe', region: 'North East', code: 'GO' },
  { countryId: 160, name: 'Taraba', region: 'North East', code: 'TA' },
  { countryId: 160, name: 'Yobe', region: 'North East', code: 'YO' },

  // North West
  { countryId: 160, name: 'Jigawa', region: 'North West', code: 'JI' },
  { countryId: 160, name: 'Kaduna', region: 'North West', code: 'KD' },
  { countryId: 160, name: 'Kano', region: 'North West', code: 'KN' },
  { countryId: 160, name: 'Katsina', region: 'North West', code: 'KT' },
  { countryId: 160, name: 'Kebbi', region: 'North West', code: 'KE' },
  { countryId: 160, name: 'Sokoto', region: 'North West', code: 'SO' },
  { countryId: 160, name: 'Zamfara', region: 'North West', code: 'ZA' },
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
  { name: 'Demsa', stateId: 25 },
  { name: 'Fufore', stateId: 25 },
  { name: 'Ganaye', stateId: 25 },
  { name: 'Gireri', stateId: 25 },
  { name: 'Gombi', stateId: 25 },
  { name: 'Guyuk', stateId: 25 },
  { name: 'Hong', stateId: 25 },
  { name: 'Jada', stateId: 25 },
  { name: 'Lamurde', stateId: 25 },
  { name: 'Madagali', stateId: 25 },
  { name: 'Maiha', stateId: 25 },
  { name: 'Mayo-Belwa', stateId: 25 },
  { name: 'Michika', stateId: 25 },
  { name: 'Mubi North', stateId: 25 },
  { name: 'Mubi South', stateId: 25 },
  { name: 'Numan', stateId: 25 },
  { name: 'Shelleng', stateId: 25 },
  { name: 'Song', stateId: 25 },
  { name: 'Toungo', stateId: 25 },
  { name: 'Yola North', stateId: 25 },
  { name: 'Yola South', stateId: 25 },
  { name: 'Abak', stateId: 6 },
  { name: 'Eastern Obolo', stateId: 6 },
  { name: 'Eket', stateId: 6 },
  { name: 'Esit Eket', stateId: 6 },
  { name: 'Essien Udim', stateId: 6 },
  { name: 'Etim Ekpo', stateId: 6 },
  { name: 'Etinan', stateId: 6 },
  { name: 'Ibeno', stateId: 6 },
  { name: 'Ibesikpo Asutan', stateId: 6 },
  { name: 'Ibiono Ibom', stateId: 6 },
  { name: 'Ika', stateId: 6 },
  { name: 'Ikono', stateId: 6 },
  { name: 'Ikot Abasi', stateId: 6 },
  { name: 'Ikot Ekpene', stateId: 6 },
  { name: 'Ini', stateId: 6 },
  { name: 'Itu', stateId: 6 },
  { name: 'Mbo', stateId: 6 },
  { name: 'Mkpat Enin', stateId: 6 },
  { name: 'Nsit Atai', stateId: 6 },
  { name: 'Nsit Ibom', stateId: 6 },
  { name: 'Nsit Ubium', stateId: 6 },
  { name: 'Obot Akara', stateId: 6 },
  { name: 'Okobo', stateId: 6 },
  { name: 'Onna', stateId: 6 },
  { name: 'Oron', stateId: 6 },
  { name: 'Oruk Anam', stateId: 6 },
  { name: 'Udung Uko', stateId: 6 },
  { name: 'Ukanafun', stateId: 6 },
  { name: 'Uruan', stateId: 6 },
  { name: 'Urue-Offong/Oruko', stateId: 6 },
  { name: 'Uyo', stateId: 6 },
  { name: 'Aguata', stateId: 2 },
  { name: 'Anambra East', stateId: 2 },
  { name: 'Anambra West', stateId: 2 },
  { name: 'Anaocha', stateId: 2 },
  { name: 'Awka North', stateId: 2 },
  { name: 'Awka South', stateId: 2 },
  { name: 'Ayamelum', stateId: 2 },
  { name: 'Dunukofia', stateId: 2 },
  { name: 'Ekwusigo', stateId: 2 },
  { name: 'Idemili North', stateId: 2 },
  { name: 'Idemili south', stateId: 2 },
  { name: 'Ihiala', stateId: 2 },
  { name: 'Njikoka', stateId: 2 },
  { name: 'Nnewi North', stateId: 2 },
  { name: 'Nnewi South', stateId: 2 },
  { name: 'Ogbaru', stateId: 2 },
  { name: 'Onitsha North', stateId: 2 },
  { name: 'Onitsha South', stateId: 2 },
  { name: 'Orumba North', stateId: 2 },
  { name: 'Orumba South', stateId: 2 },
  { name: 'Oyi', stateId: 2 },
  { name: 'Alkaleri', stateId: 26 },
  { name: 'Bauchi', stateId: 26 },
  { name: 'Bogoro', stateId: 26 },
  { name: 'Damban', stateId: 26 },
  { name: 'Darazo', stateId: 26 },
  { name: 'Dass', stateId: 26 },
  { name: 'Ganjuwa', stateId: 26 },
  { name: 'Giade', stateId: 26 },
  { name: 'Itas/Gadau', stateId: 26 },
  { name: "Jama'are", stateId: 26 },
  { name: 'Katagum', stateId: 26 },
  { name: 'Kirfi', stateId: 26 },
  { name: 'Misau', stateId: 26 },
  { name: 'Ningi', stateId: 26 },
  { name: 'Shira', stateId: 26 },
  { name: 'Tafawa-Balewa', stateId: 26 },
  { name: 'Toro', stateId: 26 },
  { name: 'Warji', stateId: 26 },
  { name: 'Zaki', stateId: 26 },
  { name: 'Brass', stateId: 7 },
  { name: 'Ekeremor', stateId: 7 },
  { name: 'Kolokuma/Opokuma', stateId: 7 },
  { name: 'Nembe', stateId: 7 },
  { name: 'Ogbia', stateId: 7 },
  { name: 'Sagbama', stateId: 7 },
  { name: 'Southern Jaw', stateId: 7 },
  { name: 'Yenegoa', stateId: 7 },
  { name: 'Ado', stateId: 18 },
  { name: 'Agatu', stateId: 18 },
  { name: 'Apa', stateId: 18 },
  { name: 'Buruku', stateId: 18 },
  { name: 'Gboko', stateId: 18 },
  { name: 'Guma', stateId: 18 },
  { name: 'Gwer East', stateId: 18 },
  { name: 'Gwer West', stateId: 18 },
  { name: 'Katsina-Ala', stateId: 18 },
  { name: 'Konshisha', stateId: 18 },
  { name: 'Kwande', stateId: 18 },
  { name: 'Logo', stateId: 18 },
  { name: 'Makurdi', stateId: 18 },
  { name: 'Obi', stateId: 18 },
  { name: 'Ogbadibo', stateId: 18 },
  { name: 'Oju', stateId: 18 },
  { name: 'Okpokwu', stateId: 18 },
  { name: 'Ohimini', stateId: 18 },
  { name: 'Oturkpo', stateId: 18 },
  { name: 'Tarka', stateId: 18 },
  { name: 'Ukum', stateId: 18 },
  { name: 'Ushongo', stateId: 18 },
  { name: 'Vandeikya', stateId: 18 },
  { name: 'Abadam', stateId: 27 },
  { name: 'Askira/Uba', stateId: 27 },
  { name: 'Bama', stateId: 27 },
  { name: 'Bayo', stateId: 27 },
  { name: 'Biu', stateId: 27 },
  { name: 'Chibok', stateId: 27 },
  { name: 'Damboa', stateId: 27 },
  { name: 'Dikwa', stateId: 27 },
  { name: 'Gubio', stateId: 27 },
  { name: 'Guzamala', stateId: 27 },
  { name: 'Gwoza', stateId: 27 },
  { name: 'Hawul', stateId: 27 },
  { name: 'Jere', stateId: 27 },
  { name: 'Kaga', stateId: 27 },
  { name: 'Kala/Balge', stateId: 27 },
  { name: 'Konduga', stateId: 27 },
  { name: 'Kukawa', stateId: 27 },
  { name: 'Kwaya Kusar', stateId: 27 },
  { name: 'Mafa', stateId: 27 },
  { name: 'Magumeri', stateId: 27 },
  { name: 'Maiduguri', stateId: 27 },
  { name: 'Marte', stateId: 27 },
  { name: 'Mobbar', stateId: 27 },
  { name: 'Monguno', stateId: 27 },
  { name: 'Ngala', stateId: 27 },
  { name: 'Nganzai', stateId: 27 },
  { name: 'Shani', stateId: 27 },
  { name: 'Akpabuyo', stateId: 8 },
  { name: 'Odukpani', stateId: 8 },
  { name: 'Akamkpa', stateId: 8 },
  { name: 'Biase', stateId: 8 },
  { name: 'Abi', stateId: 8 },
  { name: 'Ikom', stateId: 8 },
  { name: 'Yarkur', stateId: 8 },
  { name: 'Odubra', stateId: 8 },
  { name: 'Boki', stateId: 8 },
  { name: 'Ogoja', stateId: 8 },
  { name: 'Yala', stateId: 8 },
  { name: 'Obanliku', stateId: 8 },
  { name: 'Obudu', stateId: 8 },
  { name: 'Calabar South', stateId: 8 },
  { name: 'Etung', stateId: 8 },
  { name: 'Bekwara', stateId: 8 },
  { name: 'Bakassi', stateId: 8 },
  { name: 'Calabar Municipality', stateId: 8 },
  { name: 'Oshimili', stateId: 9 },
  { name: 'Aniocha', stateId: 9 },
  { name: 'Aniocha South', stateId: 9 },
  { name: 'Ika South', stateId: 9 },
  { name: 'Ika North-East', stateId: 9 },
  { name: 'Ndokwa West', stateId: 9 },
  { name: 'Ndokwa East', stateId: 9 },
  { name: 'Isoko south', stateId: 9 },
  { name: 'Isoko North', stateId: 9 },
  { name: 'Bomadi', stateId: 9 },
  { name: 'Burutu', stateId: 9 },
  { name: 'Ughelli South', stateId: 9 },
  { name: 'Ughelli North', stateId: 9 },
  { name: 'Ethiope West', stateId: 9 },
  { name: 'Ethiope East', stateId: 9 },
  { name: 'Sapele', stateId: 9 },
  { name: 'Okpe', stateId: 9 },
  { name: 'Warri North', stateId: 9 },
  { name: 'Warri South', stateId: 9 },
  { name: 'Uvwie', stateId: 9 },
  { name: 'Udu', stateId: 9 },
  { name: 'Warri Central', stateId: 9 },
  { name: 'Ukwani', stateId: 9 },
  { name: 'Oshimili North', stateId: 9 },
  { name: 'Patani', stateId: 9 },
  { name: 'Afikpo South', stateId: 3 },
  { name: 'Afikpo North', stateId: 3 },
  { name: 'Onicha', stateId: 3 },
  { name: 'Ohaozara', stateId: 3 },
  { name: 'Abakaliki', stateId: 3 },
  { name: 'Ishielu', stateId: 3 },
  { name: 'lkwo', stateId: 3 },
  { name: 'Ezza', stateId: 3 },
  { name: 'Ezza South', stateId: 3 },
  { name: 'Ohaukwu', stateId: 3 },
  { name: 'Ebonyi', stateId: 3 },
  { name: 'Ivo', stateId: 3 },
  { name: 'Esan North-East', stateId: 10 },
  { name: 'Esan Central', stateId: 10 },
  { name: 'Esan West', stateId: 10 },
  { name: 'Egor', stateId: 10 },
  { name: 'Ukpoba', stateId: 10 },
  { name: 'Central', stateId: 10 },
  { name: 'Etsako Central', stateId: 10 },
  { name: 'Igueben', stateId: 10 },
  { name: 'Oredo', stateId: 10 },
  { name: 'Ovia SouthWest', stateId: 10 },
  { name: 'Ovia South-East', stateId: 10 },
  { name: 'Orhionwon', stateId: 10 },
  { name: 'Uhunmwonde', stateId: 10 },
  { name: 'Etsako East', stateId: 10 },
  { name: 'Esan South-East', stateId: 10 },
  { name: 'Ado', stateId: 12 },
  { name: 'Ekiti-East', stateId: 12 },
  { name: 'Ekiti-West', stateId: 12 },
  { name: 'Emure/Ise/Orun', stateId: 12 },
  { name: 'Ekiti South-West', stateId: 12 },
  { name: 'Ikare', stateId: 12 },
  { name: 'Irepodun', stateId: 12 },
  { name: 'Ijero', stateId: 12 },
  { name: 'Ido/Osi', stateId: 12 },
  { name: 'Oye', stateId: 12 },
  { name: 'Ikole', stateId: 12 },
  { name: 'Moba', stateId: 12 },
  { name: 'Gbonyin', stateId: 12 },
  { name: 'Efon', stateId: 12 },
  { name: 'Ise/Orun', stateId: 12 },
  { name: 'Ilejemeje.', stateId: 12 },
  { name: 'Enugu South', stateId: 4 },
  { name: 'Igbo-Eze South', stateId: 4 },
  { name: 'Enugu North', stateId: 4 },
  { name: 'Nkanu', stateId: 4 },
  { name: 'Udi Agwu', stateId: 4 },
  { name: 'Oji-River', stateId: 4 },
  { name: 'Ezeagu', stateId: 4 },
  { name: 'IgboEze North', stateId: 4 },
  { name: 'Isi-Uzo', stateId: 4 },
  { name: 'Nsukka', stateId: 4 },
  { name: 'Igbo-Ekiti', stateId: 4 },
  { name: 'Uzo-Uwani', stateId: 4 },
  { name: 'Enugu Eas', stateId: 4 },
  { name: 'Aninri', stateId: 4 },
  { name: 'Nkanu East', stateId: 4 },
  { name: 'Udenu', stateId: 4 },
  { name: 'Akko', stateId: 28 },
  { name: 'Balanga', stateId: 28 },
  { name: 'Billiri', stateId: 28 },
  { name: 'Dukku', stateId: 28 },
  { name: 'Kaltungo', stateId: 28 },
  { name: 'Kwami', stateId: 28 },
  { name: 'Shomgom', stateId: 28 },
  { name: 'Funakaye', stateId: 28 },
  { name: 'Gombe', stateId: 28 },
  { name: 'Nafada/Bajoga', stateId: 28 },
  { name: 'Yamaltu/Delta', stateId: 5 },
  { name: 'Aboh-Mbaise', stateId: 5 },
  { name: 'Ahiazu-Mbaise', stateId: 5 },
  { name: 'Ehime-Mbano', stateId: 5 },
  { name: 'Ezinihitte', stateId: 5 },
  { name: 'Ideato North', stateId: 5 },
  { name: 'Ideato South', stateId: 5 },
  { name: 'Ihitte/Uboma', stateId: 5 },
  { name: 'Ikeduru', stateId: 5 },
  { name: 'Isiala Mbano', stateId: 5 },
  { name: 'Isu', stateId: 5 },
  { name: 'Mbaitoli', stateId: 5 },
  { name: 'Mbaitoli', stateId: 5 },
  { name: 'Ngor-Okpala', stateId: 5 },
  { name: 'Njaba', stateId: 5 },
  { name: 'Nwangele', stateId: 5 },
  { name: 'Nkwerre', stateId: 5 },
  { name: 'Obowo', stateId: 5 },
  { name: 'Oguta', stateId: 5 },
  { name: 'Ohaji/Egbema', stateId: 5 },
  { name: 'Okigwe', stateId: 5 },
  { name: 'Orlu', stateId: 5 },
  { name: 'Orsu', stateId: 5 },
  { name: 'Oru East', stateId: 5 },
  { name: 'Oru West', stateId: 5 },
  { name: 'Owerri-Municipal', stateId: 5 },
  { name: 'Owerri North', stateId: 5 },
  { name: 'Owerri West', stateId: 5 },
  { name: 'Auyo', stateId: 31 },
  { name: 'Babura', stateId: 31 },
  { name: 'Birni Kudu', stateId: 31 },
  { name: 'Biriniwa', stateId: 31 },
  { name: 'Buji', stateId: 31 },
  { name: 'Dutse', stateId: 31 },
  { name: 'Gagarawa', stateId: 31 },
  { name: 'Garki', stateId: 31 },
  { name: 'Gumel', stateId: 31 },
  { name: 'Guri', stateId: 31 },
  { name: 'Gwaram', stateId: 31 },
  { name: 'Gwiwa', stateId: 31 },
  { name: 'Hadejia', stateId: 31 },
  { name: 'Jahun', stateId: 31 },
  { name: 'Kafin Hausa', stateId: 31 },
  { name: 'Kaugama Kazaure', stateId: 31 },
  { name: 'Kiri Kasamma', stateId: 31 },
  { name: 'Kiyawa', stateId: 31 },
  { name: 'Maigatari', stateId: 31 },
  { name: 'Malam Madori', stateId: 31 },
  { name: 'Miga', stateId: 31 },
  { name: 'Ringim', stateId: 31 },
  { name: 'Roni', stateId: 31 },
  { name: 'Sule-Tankarkar', stateId: 31 },
  { name: 'Taura', stateId: 31 },
  { name: 'Yankwashi', stateId: 31 },
  { name: 'Birni-Gwari', stateId: 32 },
  { name: 'Chikun', stateId: 32 },
  { name: 'Giwa', stateId: 32 },
  { name: 'Igabi', stateId: 32 },
  { name: 'Ikara', stateId: 32 },
  { name: 'jaba', stateId: 32 },
  { name: "Jema'a", stateId: 32 },
  { name: 'Kachia', stateId: 32 },
  { name: 'Kaduna North', stateId: 32 },
  { name: 'Kaduna South', stateId: 32 },
  { name: 'Kagarko', stateId: 32 },
  { name: 'Kajuru', stateId: 32 },
  { name: 'Kaura', stateId: 32 },
  { name: 'Kauru', stateId: 32 },
  { name: 'Kubau', stateId: 32 },
  { name: 'Kudan', stateId: 32 },
  { name: 'Lere', stateId: 32 },
  { name: 'Makarfi', stateId: 32 },
  { name: 'Sabon-Gari', stateId: 32 },
  { name: 'Sanga', stateId: 32 },
  { name: 'Soba', stateId: 32 },
  { name: 'Zango-Kataf', stateId: 32 },
  { name: 'Zaria', stateId: 32 },
  { name: 'Ajingi', stateId: 33 },
  { name: 'Albasu', stateId: 33 },
  { name: 'Bagwai', stateId: 33 },
  { name: 'Bebeji', stateId: 33 },
  { name: 'Bichi', stateId: 33 },
  { name: 'Bunkure', stateId: 33 },
  { name: 'Dala', stateId: 33 },
  { name: 'Dambatta', stateId: 33 },
  { name: 'Dawakin Kudu', stateId: 33 },
  { name: 'Dawakin Tofa', stateId: 33 },
  { name: 'Doguwa', stateId: 33 },
  { name: 'Fagge', stateId: 33 },
  { name: 'Gabasawa', stateId: 33 },
  { name: 'Garko', stateId: 33 },
  { name: 'Garum', stateId: 33 },
  { name: 'Mallam', stateId: 33 },
  { name: 'Gaya', stateId: 33 },
  { name: 'Gezawa', stateId: 33 },
  { name: 'Gwale', stateId: 33 },
  { name: 'Gwarzo', stateId: 33 },
  { name: 'Kabo', stateId: 33 },
  { name: 'Kano Municipal', stateId: 33 },
  { name: 'Karaye', stateId: 33 },
  { name: 'Kibiya', stateId: 33 },
  { name: 'Kiru', stateId: 33 },
  { name: 'kumbotso', stateId: 33 },
  { name: 'Kunchi', stateId: 33 },
  { name: 'Kura', stateId: 33 },
  { name: 'Madobi', stateId: 33 },
  { name: 'Makoda', stateId: 33 },
  { name: 'Minjibir', stateId: 33 },
  { name: 'Nasarawa', stateId: 33 },
  { name: 'Rano', stateId: 33 },
  { name: 'Rimin Gado', stateId: 33 },
  { name: 'Rogo', stateId: 33 },
  { name: 'Shanono', stateId: 33 },
  { name: 'Sumaila', stateId: 33 },
  { name: 'Takali', stateId: 33 },
  { name: 'Tarauni', stateId: 33 },
  { name: 'Tofa', stateId: 33 },
  { name: 'Tsanyawa', stateId: 33 },
  { name: 'Tudun Wada', stateId: 33 },
  { name: 'Ungogo', stateId: 33 },
  { name: 'Warawa', stateId: 33 },
  { name: 'Wudil', stateId: 33 },
  { name: 'Bakori', stateId: 34 },
  { name: 'Batagarawa', stateId: 34 },
  { name: 'Batsari', stateId: 34 },
  { name: 'Baure', stateId: 34 },
  { name: 'Bindawa', stateId: 34 },
  { name: 'Charanchi', stateId: 34 },
  { name: 'Dandume', stateId: 34 },
  { name: 'Danja', stateId: 34 },
  { name: 'Dan Musa', stateId: 34 },
  { name: 'Daura', stateId: 34 },
  { name: 'Dutsi', stateId: 34 },
  { name: 'Dutsin-Ma', stateId: 34 },
  { name: 'Faskari', stateId: 34 },
  { name: 'Funtua', stateId: 34 },
  { name: 'Ingawa', stateId: 34 },
  { name: 'Jibia', stateId: 34 },
  { name: 'Kafur', stateId: 34 },
  { name: 'Kaita', stateId: 34 },
  { name: 'Kankara', stateId: 34 },
  { name: 'Kankia', stateId: 34 },
  { name: 'Katsina', stateId: 34 },
  { name: 'Kurfi', stateId: 34 },
  { name: 'Kusada', stateId: 34 },
  { name: "Mai'Adua", stateId: 34 },
  { name: 'Malumfashi', stateId: 34 },
  { name: 'Mani', stateId: 34 },
  { name: 'Mashi', stateId: 34 },
  { name: 'Matazuu', stateId: 34 },
  { name: 'Musawa', stateId: 34 },
  { name: 'Rimi', stateId: 34 },
  { name: 'Sabuwa', stateId: 34 },
  { name: 'Safana', stateId: 34 },
  { name: 'Sandamu', stateId: 34 },
  { name: 'Zango', stateId: 34 },
  { name: 'Aleiro', stateId: 35 },
  { name: 'Arewa-Dandi', stateId: 35 },
  { name: 'Argungu', stateId: 35 },
  { name: 'Augie', stateId: 35 },
  { name: 'Bagudo', stateId: 35 },
  { name: 'Birnin Kebbi', stateId: 35 },
  { name: 'Bunza', stateId: 35 },
  { name: 'Dandi', stateId: 35 },
  { name: 'Fakai', stateId: 35 },
  { name: 'Gwandu', stateId: 35 },
  { name: 'Jega', stateId: 35 },
  { name: 'Kalgo', stateId: 35 },
  { name: 'Koko/Besse', stateId: 35 },
  { name: 'Maiyama', stateId: 35 },
  { name: 'Ngaski', stateId: 35 },
  { name: 'Sakaba', stateId: 35 },
  { name: 'Shanga', stateId: 35 },
  { name: 'Suru', stateId: 35 },
  { name: 'Wasagu/Danko', stateId: 35 },
  { name: 'Yauri', stateId: 35 },
  { name: 'Zuru', stateId: 35 },
  { name: 'Adavi', stateId: 19 },
  { name: 'Ajaokuta', stateId: 19 },
  { name: 'Ankpa', stateId: 19 },
  { name: 'Bassa', stateId: 19 },
  { name: 'Dekina', stateId: 19 },
  { name: 'Ibaji', stateId: 19 },
  { name: 'Idah', stateId: 19 },
  { name: 'Igalamela-Odolu', stateId: 19 },
  { name: 'Ijumu', stateId: 19 },
  { name: 'Kabba/Bunu', stateId: 19 },
  { name: 'Kogi', stateId: 19 },
  { name: 'Lokoja', stateId: 19 },
  { name: 'Mopa-Muro', stateId: 19 },
  { name: 'Ofu', stateId: 19 },
  { name: 'Ogori/Mangongo', stateId: 19 },
  { name: 'Okehi', stateId: 19 },
  { name: 'Okene', stateId: 19 },
  { name: 'Olamabolo', stateId: 19 },
  { name: 'Omala', stateId: 19 },
  { name: 'Yagba East', stateId: 19 },
  { name: 'Yagba West', stateId: 19 },
  { name: 'Asa', stateId: 20 },
  { name: 'Baruten', stateId: 20 },
  { name: 'Edu', stateId: 20 },
  { name: 'Ekiti', stateId: 20 },
  { name: 'Ifelodun', stateId: 20 },
  { name: 'Ilorin East', stateId: 20 },
  { name: 'Ilorin West', stateId: 20 },
  { name: 'Irepodun', stateId: 20 },
  { name: 'Isin', stateId: 20 },
  { name: 'Kaiama', stateId: 20 },
  { name: 'Moro', stateId: 20 },
  { name: 'Offa', stateId: 20 },
  { name: 'Oke-Ero', stateId: 20 },
  { name: 'Oyun', stateId: 20 },
  { name: 'Pategi', stateId: 20 },
  { name: 'Agege', stateId: 13 },
  { name: 'Ajeromi-Ifelodun', stateId: 13 },
  { name: 'Alimosho', stateId: 13 },
  { name: 'Amuwo-Odofin', stateId: 13 },
  { name: 'Apapa', stateId: 13 },
  { name: 'Badagry', stateId: 13 },
  { name: 'Epe', stateId: 13 },
  { name: 'Eti-Osa', stateId: 13 },
  { name: 'Ibeju/Lekki', stateId: 13 },
  { name: 'Ifako-Ijaye', stateId: 13 },
  { name: 'Ikeja', stateId: 13 },
  { name: 'Ikorodu', stateId: 13 },
  { name: 'Kosofe', stateId: 13 },
  { name: 'Lagos Island', stateId: 13 },
  { name: 'Lagos Mainland', stateId: 13 },
  { name: 'Mushin', stateId: 13 },
  { name: 'Ojo', stateId: 13 },
  { name: 'Oshodi-Isolo', stateId: 13 },
  { name: 'Shomolu', stateId: 13 },
  { name: 'Surulere', stateId: 13 },
  { name: 'Akwanga', stateId: 21 },
  { name: 'Awe', stateId: 21 },
  { name: 'Doma', stateId: 21 },
  { name: 'Karu', stateId: 21 },
  { name: 'Keana', stateId: 21 },
  { name: 'Keffi', stateId: 21 },
  { name: 'Kokona', stateId: 21 },
  { name: 'Lafia', stateId: 21 },
  { name: 'Nasarawa', stateId: 21 },
  { name: 'Nasarawa-Eggon', stateId: 21 },
  { name: 'Obi', stateId: 21 },
  { name: 'Toto', stateId: 21 },
  { name: 'Wamba', stateId: 21 },
  { name: 'Agaie', stateId: 22 },
  { name: 'Agwara', stateId: 22 },
  { name: 'Bida', stateId: 22 },
  { name: 'Borgu', stateId: 22 },
  { name: 'Bosso', stateId: 22 },
  { name: 'Chanchaga', stateId: 22 },
  { name: 'Edati', stateId: 22 },
  { name: 'Gbako', stateId: 22 },
  { name: 'Gurara', stateId: 22 },
  { name: 'Katcha', stateId: 22 },
  { name: 'Kontagora', stateId: 22 },
  { name: 'Lapai', stateId: 22 },
  { name: 'Lavun', stateId: 22 },
  { name: 'Magama', stateId: 22 },
  { name: 'Mariga', stateId: 22 },
  { name: 'Mashegu', stateId: 22 },
  { name: 'Mokwa', stateId: 22 },
  { name: 'Muya', stateId: 22 },
  { name: 'Pailoro', stateId: 22 },
  { name: 'Rafi', stateId: 22 },
  { name: 'Rijau', stateId: 22 },
  { name: 'Shiroro', stateId: 22 },
  { name: 'Suleja', stateId: 22 },
  { name: 'Tafa', stateId: 22 },
  { name: 'Wushishi', stateId: 22 },
  { name: 'Abeokuta North', stateId: 14 },
  { name: 'Abeokuta South', stateId: 14 },
  { name: 'Ado-Odo/Ota', stateId: 14 },
  { name: 'Egbado North', stateId: 14 },
  { name: 'Egbado South', stateId: 14 },
  { name: 'Ewekoro', stateId: 14 },
  { name: 'Ifo', stateId: 14 },
  { name: 'Ijebu East', stateId: 14 },
  { name: 'Ijebu North', stateId: 14 },
  { name: 'Ijebu North East', stateId: 14 },
  { name: 'Ijebu Ode', stateId: 14 },
  { name: 'Ikenne', stateId: 14 },
  { name: 'Imeko-Afon', stateId: 14 },
  { name: 'Ipokia', stateId: 14 },
  { name: 'Obafemi-Owode', stateId: 14 },
  { name: 'Ogun Waterside', stateId: 14 },
  { name: 'Odeda', stateId: 14 },
  { name: 'Odogbolu', stateId: 14 },
  { name: 'Remo North', stateId: 14 },
  { name: 'Shagamu', stateId: 14 },
  { name: 'Akoko North East', stateId: 15 },
  { name: 'Akoko North West', stateId: 15 },
  { name: 'Akoko South Akure East', stateId: 15 },
  { name: 'Akoko South West', stateId: 15 },
  { name: 'Akure North', stateId: 15 },
  { name: 'Akure South', stateId: 15 },
  { name: 'Ese-Odo', stateId: 15 },
  { name: 'Idanre', stateId: 15 },
  { name: 'Ifedore', stateId: 15 },
  { name: 'Ilaje', stateId: 15 },
  { name: 'Ile-Oluji', stateId: 15 },
  { name: 'Okeigbo', stateId: 15 },
  { name: 'Irele', stateId: 15 },
  { name: 'Odigbo', stateId: 15 },
  { name: 'Okitipupa', stateId: 15 },
  { name: 'Ondo East', stateId: 15 },
  { name: 'Ondo West', stateId: 15 },
  { name: 'Ose', stateId: 15 },
  { name: 'Owo', stateId: 15 },
  { name: 'Aiyedade', stateId: 16 },
  { name: 'Aiyedire', stateId: 16 },
  { name: 'Atakumosa East', stateId: 16 },
  { name: 'Atakumosa West', stateId: 16 },
  { name: 'Boluwaduro', stateId: 16 },
  { name: 'Boripe', stateId: 16 },
  { name: 'Ede North', stateId: 16 },
  { name: 'Ede South', stateId: 16 },
  { name: 'Egbedore', stateId: 16 },
  { name: 'Ejigbo', stateId: 16 },
  { name: 'Ife Central', stateId: 16 },
  { name: 'Ife East', stateId: 16 },
  { name: 'Ife North', stateId: 16 },
  { name: 'Ife South', stateId: 16 },
  { name: 'Ifedayo', stateId: 16 },
  { name: 'Ifelodun', stateId: 16 },
  { name: 'Ila', stateId: 16 },
  { name: 'Ilesha East', stateId: 16 },
  { name: 'Ilesha West', stateId: 16 },
  { name: 'Irepodun', stateId: 16 },
  { name: 'Irewole', stateId: 16 },
  { name: 'Isokan', stateId: 16 },
  { name: 'Iwo', stateId: 16 },
  { name: 'Obokun', stateId: 16 },
  { name: 'Odo-Otin', stateId: 16 },
  { name: 'Ola-Oluwa', stateId: 16 },
  { name: 'Olorunda', stateId: 16 },
  { name: 'Oriade', stateId: 16 },
  { name: 'Orolu', stateId: 16 },
  { name: 'Osogbo', stateId: 16 },
  { name: 'Afijio', stateId: 17 },
  { name: 'Akinyele', stateId: 17 },
  { name: 'Atiba', stateId: 17 },
  { name: 'Atigbo', stateId: 17 },
  { name: 'Egbeda', stateId: 17 },
  { name: 'IbadanCentral', stateId: 17 },
  { name: 'Ibadan North', stateId: 17 },
  { name: 'Ibadan North West', stateId: 17 },
  { name: 'Ibadan South East', stateId: 17 },
  { name: 'Ibadan South West', stateId: 17 },
  { name: 'Ibarapa Central', stateId: 17 },
  { name: 'Ibarapa East', stateId: 17 },
  { name: 'Ibarapa North', stateId: 17 },
  { name: 'Ido', stateId: 17 },
  { name: 'Irepo', stateId: 17 },
  { name: 'Iseyin', stateId: 17 },
  { name: 'Itesiwaju', stateId: 17 },
  { name: 'Iwajowa', stateId: 17 },
  { name: 'Kajola', stateId: 17 },
  { name: 'Lagelu Ogbomosho North', stateId: 17 },
  { name: 'Ogbmosho South', stateId: 17 },
  { name: 'Ogo Oluwa', stateId: 17 },
  { name: 'Olorunsogo', stateId: 17 },
  { name: 'Oluyole', stateId: 17 },
  { name: 'Ona-Ara', stateId: 17 },
  { name: 'Orelope', stateId: 17 },
  { name: 'Ori Ire', stateId: 17 },
  { name: 'Oyo East', stateId: 17 },
  { name: 'Oyo West', stateId: 17 },
  { name: 'Saki East', stateId: 17 },
  { name: 'Saki West', stateId: 17 },
  { name: 'Surulere', stateId: 17 },
  { name: 'Barikin Ladi', stateId: 23 },
  { name: 'Bassa', stateId: 23 },
  { name: 'Bokkos', stateId: 23 },
  { name: 'Jos East', stateId: 23 },
  { name: 'Jos North', stateId: 23 },
  { name: 'Jos South', stateId: 23 },
  { name: 'Kanam', stateId: 23 },
  { name: 'Kanke', stateId: 23 },
  { name: 'Langtang North', stateId: 23 },
  { name: 'Langtang South', stateId: 23 },
  { name: 'Mangu', stateId: 23 },
  { name: 'Mikang', stateId: 23 },
  { name: 'Pankshin', stateId: 23 },
  { name: "Qua'an Pan", stateId: 23 },
  { name: 'Riyom', stateId: 23 },
  { name: 'Shendam', stateId: 23 },
  { name: 'Wase', stateId: 23 },
  { name: 'Abua/Odual', stateId: 11 },
  { name: 'Ahoada East', stateId: 11 },
  { name: 'Ahoada West', stateId: 11 },
  { name: 'Akuku Toru', stateId: 11 },
  { name: 'Andoni', stateId: 11 },
  { name: 'Asari-Toru', stateId: 11 },
  { name: 'Bonny', stateId: 11 },
  { name: 'Degema', stateId: 11 },
  { name: 'Emohua', stateId: 11 },
  { name: 'Eleme', stateId: 11 },
  { name: 'Etche', stateId: 11 },
  { name: 'Gokana', stateId: 11 },
  { name: 'Ikwerre', stateId: 11 },
  { name: 'Khana', stateId: 11 },
  { name: 'Obia/Akpor', stateId: 11 },
  { name: 'Ogba/Egbema/Ndoni', stateId: 11 },
  { name: 'Ogu/Bolo', stateId: 11 },
  { name: 'Okrika', stateId: 11 },
  { name: 'Omumma', stateId: 11 },
  { name: 'Opobo/Nkoro', stateId: 11 },
  { name: 'Oyigbo', stateId: 11 },
  { name: 'Port-Harcourt', stateId: 11 },
  { name: 'Tai', stateId: 11 },
  { name: 'Binji', stateId: 36 },
  { name: 'Bodinga', stateId: 36 },
  { name: 'Dange-shnsi', stateId: 36 },
  { name: 'Gada', stateId: 36 },
  { name: 'Goronyo', stateId: 36 },
  { name: 'Gudu', stateId: 36 },
  { name: 'Gawabawa', stateId: 36 },
  { name: 'Illela', stateId: 36 },
  { name: 'Isa', stateId: 36 },
  { name: 'Kware', stateId: 36 },
  { name: 'kebbe', stateId: 36 },
  { name: 'Rabah', stateId: 36 },
  { name: 'Sabon birni', stateId: 36 },
  { name: 'Shagari', stateId: 36 },
  { name: 'Silame', stateId: 36 },
  { name: 'Sokoto North', stateId: 36 },
  { name: 'Sokoto South', stateId: 36 },
  { name: 'Tambuwal', stateId: 36 },
  { name: 'Tqngaza', stateId: 36 },
  { name: 'Tureta', stateId: 36 },
  { name: 'Wamako', stateId: 36 },
  { name: 'Wurno', stateId: 36 },
  { name: 'Yabo', stateId: 36 },
  { name: 'Ardo-kola', stateId: 29 },
  { name: 'Bali', stateId: 29 },
  { name: 'Donga', stateId: 29 },
  { name: 'Gashaka', stateId: 29 },
  { name: 'Cassol', stateId: 29 },
  { name: 'Ibi', stateId: 29 },
  { name: 'Jalingo', stateId: 29 },
  { name: 'Karin-Lamido', stateId: 29 },
  { name: 'Kurmi', stateId: 29 },
  { name: 'Lau', stateId: 29 },
  { name: 'Sardauna', stateId: 29 },
  { name: 'Takum', stateId: 29 },
  { name: 'Ussa', stateId: 29 },
  { name: 'Wukari', stateId: 29 },
  { name: 'Yorro', stateId: 29 },
  { name: 'Zing', stateId: 29 },
  { name: 'Bade', stateId: 30 },
  { name: 'Bursari', stateId: 30 },
  { name: 'Damaturu', stateId: 30 },
  { name: 'Fika', stateId: 30 },
  { name: 'Fune', stateId: 30 },
  { name: 'Geidam', stateId: 30 },
  { name: 'Gujba', stateId: 30 },
  { name: 'Gulani', stateId: 30 },
  { name: 'Jakusko', stateId: 30 },
  { name: 'Karasuwa', stateId: 30 },
  { name: 'Karawa', stateId: 30 },
  { name: 'Machina', stateId: 30 },
  { name: 'Nangere', stateId: 30 },
  { name: 'Nguru Potiskum', stateId: 30 },
  { name: 'Tarmua', stateId: 30 },
  { name: 'Yunusari', stateId: 30 },
  { name: 'Yusufari', stateId: 30 },
  { name: 'Anka', stateId: 37 },
  { name: 'Bakura', stateId: 37 },
  { name: 'Birnin Magaji', stateId: 37 },
  { name: 'Bukkuyum', stateId: 37 },
  { name: 'Bungudu', stateId: 37 },
  { name: 'Gummi', stateId: 37 },
  { name: 'Gusau', stateId: 37 },
  { name: 'Kaura', stateId: 37 },
  { name: 'Namoda', stateId: 37 },
  { name: 'Maradun', stateId: 37 },
  { name: 'Maru', stateId: 37 },
  { name: 'Shinkafi', stateId: 37 },
  { name: 'Talata Mafara', stateId: 37 },
  { name: 'Tsafe', stateId: 37 },
  { name: 'Zurmi', stateId: 37 },
  { name: 'Gwagwalada', stateId: 24 },
  { name: 'Maitama', stateId: 24 },
  { name: 'Garki', stateId: 24 },
  { name: 'Abuja (Municipal)', stateId: 24 },
  { name: 'Wuse', stateId: 24 },
];

const currencies = [
  { code: 'NGN', name: 'Nigerian Naira', symbol: '₦', isActive: true },
  { code: 'USD', name: 'United States Dollar', symbol: '$', isActive: true },
  { code: 'EUR', name: 'Euro', symbol: '€', isActive: true },
  { code: 'GBP', name: 'British Pound Sterling', symbol: '£', isActive: true },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'CA$', isActive: true },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', isActive: true },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', isActive: true },
  { code: 'CNY', name: 'Chinese Yuan', symbol: 'CN¥', isActive: true },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF', isActive: true },
  { code: 'GHS', name: 'Ghanaian Cedi', symbol: '₵', isActive: true },
  { code: 'KES', name: 'Kenyan Shilling', symbol: 'KSh', isActive: true },
  { code: 'ZAR', name: 'South African Rand', symbol: 'R', isActive: true },
];

const createCurrencies = async () => {
  const existingCurrencyCodes = new Set((await Currency.findAll({ attributes: ['code'] })).map((c) => c.dataValues.code));
  const newCurrencies = currencies.filter((c) => !existingCurrencyCodes.has(c.code));
  if (newCurrencies.length > 0) {
    await Currency.bulkCreate(newCurrencies);
    logger.info('Currencies created'.rainbow);
  }
};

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
  const existingRegionNames = new Set(
    (await Region.findAll({ attributes: ['title'] })).map((region) => region.dataValues.name)
  );
  const newRegions = createRegion.filter((region) => !existingRegionNames.has(region.name));
  if (newRegions.length > 0) {
    await Region.bulkCreate(newRegions);
    logger.info('Regions created'.rainbow);
  }
};

const createBeneficiary = [
  {
    surname: 'Adebayo',
    firstName: 'Chukwuemeka',
    otherName: 'Oluwaseun',
    dob: '1985-03-15',
    sex: 'male',
    occupation: 'Software Engineer',
    incomeLevel: 'medium',
    maritalStatus: 'married',
    householdSize: 4,
    telephoneNo: '08012345678',
    bankName: 'GTBank',
    accountName: 'Chukwuemeka Adebayo',
    accountNo: '0123456789',
    stateOfOrigin: 'Lagos',
    cityOfOrigin: 'Ikeja',
    stateOfResidence: 'Lagos',
    cityOfResidence: 'Surulere',
    relationship: 'self',
    nidhh: '12345678901',
    nin: '12345678901',
    bvn: '12345678901',
    fullName: 'Chukwuemeka Oluwaseun Adebayo',
    address: '123 Allen Avenue, Ikeja, Lagos',
    religion: 'Christianity',
  },
  {
    surname: 'Okafor',
    firstName: 'Amina',
    otherName: 'Fatima',
    dob: '1992-07-22',
    sex: 'female',
    occupation: 'Teacher',
    incomeLevel: 'low',
    maritalStatus: 'single',
    householdSize: 2,
    telephoneNo: '08023456789',
    bankName: 'Access Bank',
    accountName: 'Amina Okafor',
    accountNo: '0234567890',
    stateOfOrigin: 'Anambra',
    cityOfOrigin: 'Awka',
    stateOfResidence: 'Abuja',
    cityOfResidence: 'Garki',
    relationship: 'self',
    nidhh: '23456789012',
    nin: '23456789012',
    bvn: '23456789012',
    fullName: 'Amina Fatima Okafor',
    address: '45 Wuse Road, Garki, Abuja',
    religion: 'Islam',
  },
  {
    surname: 'Ibrahim',
    firstName: 'Emmanuel',
    otherName: 'Sunday',
    dob: '1978-11-08',
    sex: 'male',
    occupation: 'Doctor',
    incomeLevel: 'high',
    maritalStatus: 'married',
    householdSize: 5,
    telephoneNo: '08034567890',
    bankName: 'First Bank',
    accountName: 'Emmanuel Ibrahim',
    accountNo: '0345678901',
    stateOfOrigin: 'Kano',
    cityOfOrigin: 'Kano',
    stateOfResidence: 'Kano',
    cityOfResidence: 'Nassarawa',
    relationship: 'self',
    nidhh: '34567890123',
    nin: '34567890123',
    bvn: '34567890123',
    fullName: 'Emmanuel Sunday Ibrahim',
    address: '78 Ahmadu Bello Way, Nassarawa, Kano',
    religion: 'Christianity',
  },
  {
    surname: 'Okonkwo',
    firstName: 'Chioma',
    otherName: 'Blessing',
    dob: '1989-05-30',
    sex: 'female',
    occupation: 'Lawyer',
    incomeLevel: 'medium',
    maritalStatus: 'divorced',
    householdSize: 2,
    telephoneNo: '08045678901',
    bankName: 'Zenith Bank',
    accountName: 'Chioma Okonkwo',
    accountNo: '0456789012',
    stateOfOrigin: 'Imo',
    cityOfOrigin: 'Owerri',
    stateOfResidence: 'Lagos',
    cityOfResidence: 'Victoria Island',
    relationship: 'self',
    nidhh: '45678901234',
    nin: '45678901234',
    bvn: '45678901234',
    fullName: 'Chioma Blessing Okonkwo',
    address: '12 Adeola Odeku Street, Victoria Island, Lagos',
    religion: 'Christianity',
  },
  {
    surname: 'Mohammed',
    firstName: 'Patience',
    otherName: 'Grace',
    dob: '1995-09-14',
    sex: 'female',
    occupation: 'Nurse',
    incomeLevel: 'low',
    maritalStatus: 'single',
    householdSize: 1,
    telephoneNo: '08056789012',
    bankName: 'UBA',
    accountName: 'Patience Mohammed',
    accountNo: '0567890123',
    stateOfOrigin: 'Kaduna',
    cityOfOrigin: 'Kaduna',
    stateOfResidence: 'Kaduna',
    cityOfResidence: 'Ungwan Rimi',
    relationship: 'self',
    nidhh: '56789012345',
    nin: '56789012345',
    bvn: '56789012345',
    fullName: 'Patience Grace Mohammed',
    address: '34 Independence Way, Ungwan Rimi, Kaduna',
    religion: 'Christianity',
  },
  {
    surname: 'Adekunle',
    firstName: 'Tunde',
    otherName: 'Babatunde',
    dob: '1987-12-05',
    sex: 'male',
    occupation: 'Engineer',
    incomeLevel: 'high',
    maritalStatus: 'married',
    householdSize: 3,
    telephoneNo: '08067890123',
    bankName: 'Fidelity Bank',
    accountName: 'Tunde Adekunle',
    accountNo: '0678901234',
    stateOfOrigin: 'Ogun',
    cityOfOrigin: 'Abeokuta',
    stateOfResidence: 'Lagos',
    cityOfResidence: 'Lekki',
    relationship: 'self',
    nidhh: '67890123456',
    nin: '67890123456',
    bvn: '67890123456',
    fullName: 'Tunde Babatunde Adekunle',
    address: '56 Admiralty Way, Lekki, Lagos',
    religion: 'Christianity',
  },
  {
    surname: 'Eze',
    firstName: 'Ngozi',
    otherName: 'Chiamaka',
    dob: '1991-04-18',
    sex: 'female',
    occupation: 'Accountant',
    incomeLevel: 'medium',
    maritalStatus: 'married',
    householdSize: 3,
    telephoneNo: '08078901234',
    bankName: 'GTBank',
    accountName: 'Ngozi Eze',
    accountNo: '0789012345',
    stateOfOrigin: 'Enugu',
    cityOfOrigin: 'Enugu',
    stateOfResidence: 'Abuja',
    cityOfResidence: 'Maitama',
    relationship: 'self',
    nidhh: '78901234567',
    nin: '78901234567',
    bvn: '78901234567',
    fullName: 'Ngozi Chiamaka Eze',
    address: '89 Aminu Kano Crescent, Maitama, Abuja',
    religion: 'Christianity',
  },
];
const createBeneficiaries = async () => {
  const existingBeneficiaryNames = new Set(
    (await Beneficiary.findAll({ attributes: ['surname'] })).map((beneficiary) => beneficiary.dataValues.surname)
  );
  const newBeneficiaries = createBeneficiary.filter((beneficiary) => !existingBeneficiaryNames.has(beneficiary.surname));
  if (newBeneficiaries.length > 0) {
    await Beneficiary.bulkCreate(newBeneficiaries);
    logger.info('Beneficiaries created'.rainbow);
  }
};

const createModule = [
  { name: 'training module', description: 'Training module', acronym: 'BEN' },
  { name: 'grievance resolution module', description: 'Grievance Resolution module', acronym: 'REL' },
  { name: 'data Resolution module', description: 'Data Resolution module', acronym: 'REV' },
  { name: 'Co-Responsibility module', description: 'Co-Responsibility module', acronym: 'USR' },
];

const createModules = async () => {
  const existingModuleNames = new Set(
    (await Module.findAll({ attributes: ['name'] })).map((module) => module.dataValues.name)
  );
  const newModules = createModule.filter((module) => !existingModuleNames.has(module.name));
  if (newModules.length > 0) {
    await Module.bulkCreate(newModules);
    logger.info('Modules created'.rainbow);
  }
};

const createDepartment = [
  { name: 'Accounting Department', description: 'Accounting Department', acronym: 'ACC', isDefault: true },
  { name: 'Human Resources Department', description: 'Human Resources Department', acronym: 'HR', isDefault: true },
  {
    name: 'Information Technology Department',
    description: 'Information Technology Department',
    acronym: 'IT',
    isDefault: true,
  },
  { name: 'Marketing Department', description: 'Marketing Department', acronym: 'MKT', isDefault: true },
  { name: 'Sales Department', description: 'Sales Department', acronym: 'SLS', isDefault: true },
  { name: 'Customer Service Department', description: 'Customer Service Department', acronym: 'CSS', isDefault: true },
  { name: 'Legal Department', description: 'Legal Department', acronym: 'LEG', isDefault: true },
  { name: 'Risk Management Department', description: 'Risk Management Department', acronym: 'RM', isDefault: true },
];

const createDepartments = async () => {
  // Fetch only the 'name' fields of existing departments
  const existingDepartmentNames = new Set(
    (await Department.findAll({ attributes: ['name'] })).map((department) => department.dataValues.name)
  ); 

  // Filter out departments that already exist
  const newDepartments = createDepartment.filter((department) => !existingDepartmentNames.has(department.name));
  if (newDepartments.length > 0) {
    // Bulk create departments
    await Department.bulkCreate(newDepartments);
    logger.info('basic departments created'.rainbow);    
  }
};

const organisations = [
  {
    name: 'NCTO Relief organisation',
    description: 'NCTO Relief organisation is a non-profit organisation that provides relief to the needy in Nigeria',
    website: 'https://nctorelief.com',
    industry: 'Government',
    size: 'medium',
    address: '123 Tech Street, Lagos, Nigeria',
    phone: '+2348000000000',
    email: 'info@nctorelief.com',
    isDefault: true,
  },
];

const createDefaultOrganisation = async () => {
  const existingOrganisationNames = new Set(
    (await Organisation.findAll({ attributes: ['name'] })).map((org) => org.dataValues.name)
  );
  const newOrganisations = organisations.filter((org) => !existingOrganisationNames.has(org.name));

  if (newOrganisations.length > 0) {
    await Organisation.bulkCreate(newOrganisations);
  }

  const defaultOrganisation = await Organisation.findOne({
    where: { isDefault: true },
    order: [['createdAt', 'ASC']],
  });

  if (!defaultOrganisation) {
    logger.warn('⚠️  No default organisation found to assign departments to'.yellow);
    return;
  }
  // Seed the departments to the organisation
  const departments = await Department.findAll();
  for (const department of departments) {
    await department.setOrganisation(defaultOrganisation.id);
  }
  logger.info('departments seeded to organisation'.rainbow);
};

const sponsors = [
  {
    title: 'World Food Program',
    description: 'World Food Program is a non-profit organisation that provides food to the needy in Nigeria',
    logo: 'https://www.wfp.org/sites/default/files/styles/logo/public/2023-03/wfp_logo_300x200.png',
  },
  {
    title: 'United Nations High Commissioner for Refugees',
    description:
      'United Nations High Commissioner for Refugees is a non-profit organisation that provides assistance to refugees in Nigeria',
    logo: 'https://www.unhcr.org/sites/default/files/styles/logo/public/2023-03/unhcr_logo_300x200.png',
  },
  {
    title: 'Dr kehinde Luqman Foundation',
    description: 'Dr kehinde Luqman Foundation is a non-profit organisation that provides assistance to children in Nigeria',
    logo: 'https://www.unicef.org/sites/default/files/styles/logo/public/2023-03/unicef_logo_300x200.png',
  },
  {
    title: 'Aare Razak Okoya Eleganza Foundation',
    description:
      'Aare Razak Okoya Eleganza Foundation is a non-profit organisation that provides assistance to the needy in Nigeria',
    logo: 'https://www.undp.org/sites/default/files/styles/logo/public/2023-03/undp_logo_300x200.png',
  },
  {
    title: 'Dangote Foundation',
    description:
      'United Nations Population Fund is a non-profit organisation that provides assistance to the needy in Nigeria',
    logo: 'https://www.unfpa.org/sites/default/files/styles/logo/public/2023-03/unfpa_logo_300x200.png',
  },
];

const createSponsors = async () => {
  const existingSponsorNames = new Set(
    (await ReliefSponsor.findAll({ attributes: ['title'] })).map((sponsor) => sponsor.dataValues.title)
  );
  const newSponsors = sponsors.filter((sponsor) => !existingSponsorNames.has(sponsor.title));
  if (newSponsors.length > 0) {
    await ReliefSponsor.bulkCreate(newSponsors);
  }
};

const reliefConstants = [
  {
    name: 'NGN',
    class: 'currency',
  },
  {
    name: 'USD',
    class: 'currency',
  },
  {
    name: 'EUR',
    class: 'currency',
  },
  {
    name: 'GBP',
    class: 'currency',
  },
  {
    name: 'AUD',
    class: 'currency',
  },
  {
    name: 'CAD',
    class: 'currency',
  },
  {
    name: 'CHF',
    class: 'currency',
  },
  {
    name: 'CNY',
    class: 'currency',
  },
  {
    name: 'JPY',
    class: 'currency',
  },
  {
    name: 'KRW',
    class: 'currency',
  },
  {
    name: 'MXN',
    class: 'currency',
  },
  {
    name: 'NZD',
    class: 'currency',
  },
  {
    name: 'RUB',
    class: 'currency',
  },
  {
    name: 'SAR',
    class: 'currency',
  },
  {
    name: 'SGD',
    class: 'currency',
  },
  {
    name: 'cash',
    class: 'payment_method',
  },
  {
    name: 'kind',
    class: 'payment_method',
  },
  {
    name: 'bank-transfer',
    class: 'payment_method',
  },
  {
    name: 'mobile-money',
    class: 'payment_method',
  },
  {
    name: 'voucher',
    class: 'payment_method',
  },
  {
    name: 'other',
    class: 'payment_method',
  },
  {
    name: 'monthly',
    class: 'payment_cycle',
  },
  {
    name: 'weekly',
    class: 'payment_cycle',
  },
  {
    name: 'quarterly',
    class: 'payment_cycle',
  },
  {
    name: 'yearly',
    class: 'payment_cycle',
  },
  {
    name: 'recurrent',
    class: 'payment_type',
  },
  {
    name: 'one-time',
    class: 'payment_type',
  },
  {
    name: 'under-review',
    class: 'status',
  },
  {
    name: 'approved',
    class: 'status',
  },
  {
    name: 'rejected',
    class: 'status',
  },
  {
    name: 'pending',
    class: 'status',
  },
  {
    name: 'origin',
    class: 'state_indicator',
  },
  {
    name: 'residence',
    class: 'state_indicator',
  },
  {
    name: 'age',
    class: 'disbursement_condition_field',
  },
  {
    name: 'sex',
    class: 'disbursement_condition_field',
  },
  {
    name: 'maritalStatus',
    class: 'disbursement_condition_field',
  },
  {
    name: 'incomeLevel',
    class: 'disbursement_condition_field',
  },
  {
    name: 'religion',
    class: 'disbursement_condition_field',
  },
  {
    name: 'householdSize',
    class: 'disbursement_condition_field',
  },
  {
    name: '=',
    class: 'disbursement_condition_operator',
  },
  {
    name: '!=',
    class: 'disbursement_condition_operator',
  },
  {
    name: '<',
    class: 'disbursement_condition_operator',
  },
  {
    name: '>',
    class: 'disbursement_condition_operator',
  },
  {
    name: '<=',
    class: 'disbursement_condition_operator',
  },
  {
    name: '>=',
    class: 'disbursement_condition_operator',
  },
  {
    name: 'in',
    class: 'disbursement_condition_operator',
  },
  {
    name: 'not_in',
    class: 'disbursement_condition_operator',
  }
];

const createReliefConstants = async () => {
  const existingReliefConstantNames = new Set(
    (await PublicConstant.findAll({ attributes: ['name'] })).map((reliefConstant) => reliefConstant.dataValues.name)
  );
  const newReliefConstants = reliefConstants.filter(
    (reliefConstant) => !existingReliefConstantNames.has(reliefConstant.name)
  );
  if (newReliefConstants.length > 0) {
    await PublicConstant.bulkCreate(newReliefConstants);
    logger.info('relief constants created'.rainbow); // Optional: Add logging for consistency
  }
};

// const createOrganisations = async () => {
//   // Fetch existing organisations
//   const existingOrganisationNames = new Set(
//     (await Organisation.findAll({ attributes: ['name'] })).map((org) => org.dataValues.name)
//   );

//   // Filter out organisations that already exist
//   const newOrganisations = organisations.filter((org) => !existingOrganisationNames.has(org.name));
//   if (newOrganisations.length > 0) {
//     // Bulk create organisations
//     await Organisation.bulkCreate(newOrganisations);
//     logger.info('organisations created'.rainbow);
//   }
// };

// const createDepartmentsWithOrganisation = async () => {
//   // First create organisations
//   await createOrganisations();

//   // Get created organisations to assign departmentIds
//   const createdOrganisations = await Organisation.findAll();

//   if (createdOrganisations.length > 0) {
//     // Update departments with organisationId
//     const existingDepartmentNames = new Set(
//       (await Department.findAll({ attributes: ['name'] })).map((department) => department.dataValues.name)
//     );

//     // Department data with organizationId assignment
//     const departmentsWithOrg = [
//       {
//         name: 'Engineering',
//         description: 'Software development and technical services',
//         url: 'https://techsolutions.com/engineering',
//         organizationId: createdOrganisations[0]?.id, // Tech Solutions Ltd
//       },
//       {
//         name: 'Finance',
//         description: 'Financial management and accounting services',
//         url: 'https://techsolutions.com/finance',
//         organizationId: createdOrganisations[0]?.id, // Tech Solutions Ltd
//       },
//       {
//         name: 'Marketing',
//         description: 'Marketing and brand management',
//         url: 'https://techsolutions.com/marketing',
//         organizationId: createdOrganisations[0]?.id, // Tech Solutions Ltd
//       },
//       {
//         name: 'Human Resources',
//         description: 'HR management and employee relations',
//         url: 'https://techsolutions.com/hr',
//         organizationId: createdOrganisations[0]?.id, // Tech Solutions Ltd
//       },
//       {
//         name: 'Medical Services',
//         description: 'Healthcare and medical support services',
//         url: 'https://healthcareplus.com/medical',
//         organizationId: createdOrganisations[1]?.id, // Healthcare Plus
//       },
//       {
//         name: 'Nursing Services',
//         description: 'Patient care and nursing support',
//         url: 'https://healthcareplus.com/nursing',
//         organizationId: createdOrganisations[1]?.id, // Healthcare Plus
//       },
//       {
//         name: 'Administrative',
//         description: 'Administrative and operational support',
//         url: 'https://healthcareplus.com/admin',
//         organizationId: createdOrganisations[1]?.id, // Healthcare Plus
//       },
//       {
//         name: 'Curriculum Development',
//         description: 'Educational curriculum and program development',
//         url: 'https://educationfirst.com/curriculum',
//         organizationId: createdOrganisations[2]?.id, // Education First
//       },
//       {
//         name: 'Student Services',
//         description: 'Student affairs and support services',
//         url: 'https://educationfirst.com/student',
//         organizationId: createdOrganisations[2]?.id, // Education First
//       },
//     ];

//     // Filter out departments that already exist
//     const newDepartmentsWithOrg = departmentsWithOrg.filter((dept) => !existingDepartmentNames.has(dept.name));
//     if (newDepartmentsWithOrg.length > 0) {
//       // Bulk create departments with organizationId
//       await Department.bulkCreate(newDepartmentsWithOrg);
//       logger.info('departments with organisations created'.rainbow);
//     }
//   }
// };
// always comment it out once you data is sync to prevent unnecessary code running

const initializeDatabase = async () => {
  try {
    // await createRoles();
    // await createPermissions();    
    // await createVariables();
    // await createMessageTemplates();
    // await createDefaultOrganisation();
    // await createUsers();
    // await createCountries();
    // await createStates();
    // await createCities();
    // await createRegions();
    // await createModules();
    // await createDepartments();
    // await createSponsors();
    // await createReliefConstants();
    // await createCurrencies();
    logger.info('✓ Database initialization completed successfully'.green);
  } catch (error) {
    logger.error('❌ Error in initializeDatabase:'.red);
    logger.error('Error details:'.yellow, {
      message: error?.message,
      name: error?.name,
      stack: error?.stack,
      toString: error?.toString(),
      fullError: error
    });
    throw error; // Re-throw to be caught by the outer handler
  }
};

module.exports = {
  initializeDatabase,
};
