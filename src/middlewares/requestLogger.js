const { randomUUID } = require("crypto");
const logger = require("../config/logger");

const requestLogger = (req, res, next) => {
  req.requestId = req.headers["x-request-id"] || randomUUID();
  res.setHeader("x-request-id", req.requestId);

  const start = process.hrtime.bigint();

  logger.info("Incoming request", {
    component: "http",
    requestId: req.requestId,
    method: req.method,
    url: req.originalUrl,
    ip: req.ip,
    userAgent: req.get("user-agent"),
  });

  const originalEnd = res.end;
  res.end = function (...args) {
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;

    const logData = {
      component: "http",
      requestId: req.requestId,
      method: req.method,
      url: req.originalUrl,
      status: res.statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
      contentLength: res.get("content-length") || 0,
    };

    if (res.statusCode >= 500) {
      logger.error("Request completed", logData);
    } else if (res.statusCode >= 400) {
      logger.warn("Request completed", logData);
    } else {
      logger.info("Request completed", logData);
    }

    originalEnd.apply(res, args);
  };

  next();
};

module.exports = requestLogger;
