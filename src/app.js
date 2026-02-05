const express = require("express");
const todoRoutes = require("./routes/todoRoutes");
const requestLogger = require("./middlewares/requestLogger");
const errorHandler = require("./middlewares/errorHandler");

const app = express();

app.use(express.json());
app.use(requestLogger);

app.get("/health", (req, res) => res.json({ status: "ok" }));

app.use("/todos", todoRoutes);

app.use(errorHandler);

module.exports = app;
