const mongoose = require("mongoose");
const logger = require("./logger");

let server = null;
let isShuttingDown = false;

const setServer = (s) => {
  server = s;
};

const gracefulShutdown = async (signal) => {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info("Graceful shutdown initiated", { component: "shutdown", signal });

  if (server) {
    await new Promise((resolve) => {
      server.close(() => {
        logger.info("HTTP server closed", { component: "shutdown" });
        resolve();
      });
    });
  }

  try {
    await mongoose.connection.close();
    logger.info("MongoDB connection closed", { component: "shutdown" });
  } catch (err) {
    logger.error("Error closing MongoDB", { component: "shutdown", error: err.message });
  }

  try {
    const { quitAll } = require("./redis");
    await quitAll();
    logger.info("Redis connections closed", { component: "shutdown" });
  } catch (err) {
    logger.error("Error closing Redis", { component: "shutdown", error: err.message });
  }

  process.exit(0);
};

const registerProcessHandlers = () => {
  process.on("SIGINT", () => gracefulShutdown("SIGINT"));
  process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));

  process.on("unhandledRejection", (reason) => {
    logger.error("Unhandled promise rejection", {
      component: "process",
      error: reason instanceof Error ? reason.message : reason,
      stack: reason instanceof Error ? reason.stack : undefined,
    });
    gracefulShutdown("unhandledRejection");
  });

  process.on("uncaughtException", (err) => {
    logger.error("Uncaught exception", {
      component: "process",
      error: err.message,
      stack: err.stack,
    });
    gracefulShutdown("uncaughtException");
  });
};

module.exports = { setServer, registerProcessHandlers };
