const { Op } = require('sequelize');

const determineOperator = (value, key, exactMatchKeys = []) => {
  if (typeof value === 'string' && !exactMatchKeys.includes(key)) {
    return { [Op.like]: `%${value}%` };
  }
  // You can add more type checks here for other data types and decide the operator accordingly
  return value;
};

const buildWhereCondition = (filter, exactMatchKeys = []) => {
  const condition = {};
  Object.keys(filter).forEach((key) => {
    condition[key] = determineOperator(filter[key], key, exactMatchKeys);
  });
  return condition;
};

module.exports = {
  buildWhereCondition,
};
