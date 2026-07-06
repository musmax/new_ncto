const Joi = require('joi');

const createReliefRole = {
    params: Joi.object().keys({
        reliefId: Joi.number().integer().required(),
    }),
    body: Joi.object().keys({
        name: Joi.string().required(),
        description: Joi.string().allow('', null),
        permissions: Joi.array().items(Joi.number().integer()).min(1).required(),
    }),
};

const getReliefRoles = {
    params: Joi.object().keys({
        reliefId: Joi.number().integer().required(),
    }),
};

const getReliefRole = {
    params: Joi.object().keys({
        reliefId: Joi.number().integer().required(),
        roleId: Joi.number().integer().required(),
    }),
};

const updateReliefRole = {
    params: Joi.object().keys({
        reliefId: Joi.number().integer().required(),
        roleId: Joi.number().integer().required(),
    }),
    body: Joi.object()
        .keys({
            name: Joi.string(),
            description: Joi.string().allow('', null),
            permissions: Joi.array().items(Joi.number().integer()),
        })
        .min(1),
};

const deleteReliefRole = {
    params: Joi.object().keys({
        reliefId: Joi.number().integer().required(),
        roleId: Joi.number().integer().required(),
    }),
};

module.exports = {
    createReliefRole,
    getReliefRoles,
    getReliefRole,
    updateReliefRole,
    deleteReliefRole,
};
