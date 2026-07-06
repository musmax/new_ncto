const { Permission } = require('../models/permission.model');

/**
 * Get all permissions
 * @returns {Promise<Permissions[]>}
 */
const getAllPermissions = async () => {
  return Permission.findAll();
};

/**
 * Get permissions by id
 * @param {ObjectId} id
 * @returns {Promise<Permissions>}
 */
const getPermissionsById = async (id) => {
  return Permission.findByPk(id);
};

/**
 * Get all relief permissions
 * @returns {Promise<Permissions[]>}
 */
const getReliefPermissions = async () => {
  return Permission.findAll({
    where: {
      isRelief: true,
    },
  });
};

module.exports = {
  getAllPermissions,
  getPermissionsById,
  getReliefPermissions,
};
