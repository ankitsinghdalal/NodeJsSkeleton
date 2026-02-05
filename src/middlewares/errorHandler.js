const logger = require("../config/logger");

const errorHandler = (err, req, res, next) => {
  logger.error("Unhandled request error", {
    component: "http",
    method: req.method,
    url: req.originalUrl,
    status: err.status || 500,
    error: err.message,
    stack: err.stack,
  });

  res.status(err.status || 500).json({
    error: err.message || "Internal Server Error",
  });
};

module.exports = errorHandler;
