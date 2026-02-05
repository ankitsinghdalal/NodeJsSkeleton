const Redis = require("ioredis");
const logger = require("./logger");

const poolSize = parseInt(process.env.REDIS_POOL_SIZE) || 10;
const pool = [];
let initialized = false;

const createClient = () => {
  const client = new Redis(process.env.REDIS_URL, {
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    connectTimeout: 5000,
    lazyConnect: true,
    retryStrategy(times) {
      if (times > 3) return null;
      return Math.min(times * 500, 2000);
    },
  });
  return client;
};

const connect = async () => {
  logger.info("Connecting to Redis", { component: "redis", poolSize });

  const primary = createClient();
  await primary.connect();
  logger.info("Redis primary client connected", { component: "redis" });
  pool.push(primary);

  for (let i = 1; i < poolSize; i++) {
    const client = createClient();
    await client.connect();
    pool.push(client);
  }

  initialized = true;
  logger.info("Redis pool ready", { component: "redis", poolSize });
};

let roundRobin = 0;

const getClient = () => {
  if (!initialized || pool.length === 0) {
    throw new Error("Redis pool not initialized");
  }
  const client = pool[roundRobin % pool.length];
  roundRobin = (roundRobin + 1) % pool.length;
  return client;
};

const quitAll = async () => {
  await Promise.allSettled(pool.map((c) => c.quit().catch(() => c.disconnect())));
  pool.length = 0;
  initialized = false;
  logger.info("Redis pool closed", { component: "redis" });
};

module.exports = { connect, getClient, quitAll };
