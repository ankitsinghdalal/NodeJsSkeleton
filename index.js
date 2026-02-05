require("dotenv").config({ quiet: true });
const cluster = require("cluster");
const os = require("os");
const logger = require("./src/config/logger");
const connectDB = require("./src/config/db");
const { setServer, registerProcessHandlers } = require("./src/config/shutdown");
const app = require("./src/app");

const PORT = process.env.PORT || 3000;
const nodeEnv = process.env.NODE_ENV || "development";
const numCPUs = os.cpus().length;
const MAX_WORKER_RETRIES = parseInt(process.env.MAX_WORKER_RETRIES) || 3;

if (cluster.isPrimary) {
  logger.info("Primary process starting", { environment: nodeEnv, port: PORT, workerCount: numCPUs });

  let isShuttingDown = false;
  let failureCount = 0;

  for (let i = 0; i < numCPUs; i++) {
    cluster.fork();
  }

  cluster.on("exit", (worker, code, signal) => {
    if (isShuttingDown) return;

    failureCount++;

    if (failureCount > MAX_WORKER_RETRIES) {
      logger.error("Max worker retries exceeded, shutting down", {
        role: "primary",
        failureCount,
        maxRetries: MAX_WORKER_RETRIES,
      });
      isShuttingDown = true;
      for (const id in cluster.workers) {
        cluster.workers[id].process.kill("SIGTERM");
      }
      process.exit(1);
    }

    logger.warn("Worker exited, restarting", {
      role: "primary",
      workerPid: worker.process.pid,
      exitCode: code,
      signal,
      attempt: failureCount,
      maxRetries: MAX_WORKER_RETRIES,
    });
    cluster.fork();
  });

  const shutdownPrimary = (signal) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    logger.info("Shutdown signal received, stopping workers", { role: "primary", signal });
    for (const id in cluster.workers) {
      cluster.workers[id].process.kill(signal);
    }
    setTimeout(() => process.exit(0), 5000);
  };

  process.on("SIGINT", () => shutdownPrimary("SIGINT"));
  process.on("SIGTERM", () => shutdownPrimary("SIGTERM"));
} else {
  registerProcessHandlers();

  const { connect: connectRedis } = require("./src/config/redis");

  logger.info("Worker starting up", { role: "worker", phase: "init" });

  Promise.all([connectDB(), connectRedis()])
    .then(() => {
      const server = app.listen(PORT, () => {
        logger.info("Worker ready and listening", { role: "worker", phase: "ready", port: PORT });
      });
      setServer(server);
    })
    .catch((err) => {
      logger.error("Worker failed to start", { role: "worker", phase: "startup_failed", error: err.message });
      process.exit(1);
    });
}
