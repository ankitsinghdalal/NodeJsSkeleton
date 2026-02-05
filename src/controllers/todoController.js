const logger = require("../config/logger");
const todoService = require("../services/todoService");

const getAllTodos = async (req, res) => {
  const { requestId } = req;
  logger.info("Controller: getAllTodos called", { component: "controller", requestId });

  const todos = await todoService.getAllTodos(requestId);
  res.json(todos);
};

const getTodoById = async (req, res) => {
  const { requestId } = req;
  const { id } = req.params;
  logger.info("Controller: getTodoById called", { component: "controller", requestId, todoId: id });

  const todo = await todoService.getTodoById(id, requestId);
  if (!todo) return res.status(404).json({ error: "Todo not found" });
  res.json(todo);
};

const createTodo = async (req, res) => {
  const { requestId } = req;
  const { title } = req.body;
  logger.info("Controller: createTodo called", { component: "controller", requestId, title });

  if (!title) return res.status(400).json({ error: "Title is required" });

  const todo = await todoService.createTodo(title, requestId);
  res.status(201).json(todo);
};

const updateTodo = async (req, res) => {
  const { requestId } = req;
  const { id } = req.params;
  logger.info("Controller: updateTodo called", { component: "controller", requestId, todoId: id, updates: req.body });

  const todo = await todoService.updateTodo(id, req.body, requestId);
  if (!todo) return res.status(404).json({ error: "Todo not found" });
  res.json(todo);
};

const deleteTodo = async (req, res) => {
  const { requestId } = req;
  const { id } = req.params;
  logger.info("Controller: deleteTodo called", { component: "controller", requestId, todoId: id });

  const todo = await todoService.deleteTodo(id, requestId);
  if (!todo) return res.status(404).json({ error: "Todo not found" });
  res.json(todo);
};

module.exports = { getAllTodos, getTodoById, createTodo, updateTodo, deleteTodo };
