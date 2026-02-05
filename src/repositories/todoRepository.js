const logger = require("../config/logger");
const Todo = require("../models/todo");

const findAll = async (requestId) => {
  logger.info("Repository: findAll", { component: "repository", requestId, operation: "find" });
  return Todo.find().lean();
};

const findById = async (id, requestId) => {
  logger.info("Repository: findById", { component: "repository", requestId, todoId: id, operation: "findById" });
  return Todo.findById(id).lean();
};

const create = async (data, requestId) => {
  logger.info("Repository: create", { component: "repository", requestId, operation: "create", data });
  return Todo.create(data);
};

const updateById = async (id, data, requestId) => {
  logger.info("Repository: updateById", { component: "repository", requestId, todoId: id, operation: "findByIdAndUpdate", data });
  return Todo.findByIdAndUpdate(id, data, { new: true, runValidators: true }).lean();
};

const deleteById = async (id, requestId) => {
  logger.info("Repository: deleteById", { component: "repository", requestId, todoId: id, operation: "findByIdAndDelete" });
  return Todo.findByIdAndDelete(id).lean();
};

module.exports = { findAll, findById, create, updateById, deleteById };
