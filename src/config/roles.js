const allRoles = {
  user: [],
  admin: ['getUsers', 'manageUsers', 'getOrganisations', 'manageOrganisations'],
};

const roles = Object.keys(allRoles);
const roleRights = new Map(Object.entries(allRoles));

module.exports = {
  roles,
  roleRights,
};
