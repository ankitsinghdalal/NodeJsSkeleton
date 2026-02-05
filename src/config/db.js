const mongoose = require("mongoose");
const logger = require("./logger");

const connectDB = async () => {
  const poolSize = parseInt(process.env.MONGO_POOL_SIZE) || 50;

  logger.info("Connecting to MongoDB", { component: "mongodb", poolSize });

  const conn = await mongoose.connect(process.env.MONGO_URI, {
    maxPoolSize: poolSize,
    minPoolSize: 10,
    maxIdleTimeMS: 30000,
    socketTimeoutMS: 45000,
  });

  logger.info("MongoDB connected", {
    component: "mongodb",
    host: conn.connection.host,
    database: conn.connection.name,
    poolSize,
  });
};

module.exports = connectDB;
