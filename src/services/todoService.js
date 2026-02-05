const logger = require("../config/logger");
const todoRepository = require("../repositories/todoRepository");
const { getClient } = require("../config/redis");

const CACHE_TTL = 60; // seconds

const getAllTodos = async (requestId) => {
  const client = getClient();
  const cached = await client.get("todos:all");
  if (cached) {
    logger.info("Service: getAllTodos cache hit", { component: "service", requestId, cacheKey: "todos:all" });
    return JSON.parse(cached);
  }

  logger.info("Service: getAllTodos cache miss, querying DB", { component: "service", requestId });
  const todos = await todoRepository.findAll(requestId);
  await client.set("todos:all", JSON.stringify(todos), "EX", CACHE_TTL);
  logger.info("Service: getAllTodos cached result", { component: "service", requestId, ttl: CACHE_TTL });
  return todos;
};

const getTodoById = async (id, requestId) => {
  const client = getClient();
  const cacheKey = `todos:${id}`;
  const cached = await client.get(cacheKey);
  if (cached) {
    logger.info("Service: getTodoById cache hit", { component: "service", requestId, todoId: id, cacheKey });
    return JSON.parse(cached);
  }

  logger.info("Service: getTodoById cache miss, querying DB", { component: "service", requestId, todoId: id });
  const todo = await todoRepository.findById(id, requestId);
  if (todo) {
    await client.set(cacheKey, JSON.stringify(todo), "EX", CACHE_TTL);
    logger.info("Service: getTodoById cached result", { component: "service", requestId, todoId: id, ttl: CACHE_TTL });
  }
  return todo;
};

const createTodo = async (title, requestId) => {
  logger.info("Service: createTodo", { component: "service", requestId, title });
  const todo = await todoRepository.create({ title }, requestId);
  await getClient().del("todos:all");
  logger.info("Service: createTodo cache invalidated", { component: "service", requestId, cacheKey: "todos:all" });
  return todo;
};

const updateTodo = async (id, data, requestId) => {
  logger.info("Service: updateTodo", { component: "service", requestId, todoId: id });
  const todo = await todoRepository.updateById(id, data, requestId);
  if (todo) {
    await getClient().del("todos:all", `todos:${id}`);
    logger.info("Service: updateTodo cache invalidated", { component: "service", requestId, cacheKeys: ["todos:all", `todos:${id}`] });
  }
  return todo;
};

const deleteTodo = async (id, requestId) => {
  logger.info("Service: deleteTodo", { component: "service", requestId, todoId: id });
  const todo = await todoRepository.deleteById(id, requestId);
  if (todo) {
    await getClient().del("todos:all", `todos:${id}`);
    logger.info("Service: deleteTodo cache invalidated", { component: "service", requestId, cacheKeys: ["todos:all", `todos:${id}`] });
  }
  return todo;
};

module.exports = { getAllTodos, getTodoById, createTodo, updateTodo, deleteTodo };
