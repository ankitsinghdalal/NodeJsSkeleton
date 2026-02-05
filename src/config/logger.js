const { createLogger, format, transports } = require("winston");
const cluster = require("cluster");
const util = require("util");

// LOG_FORMAT options: "pretty" | "json"
// Defaults: "pretty" in development, "json" in production
const nodeEnv = process.env.NODE_ENV || "development";
const logFormat = process.env.LOG_FORMAT || (nodeEnv === "production" ? "json" : "pretty");

const LEVEL_COLORS = {
  error: "\x1b[31m",
  warn:  "\x1b[33m",
  info:  "\x1b[32m",
  debug: "\x1b[36m",
};
const RESET = "\x1b[0m";

const processRole = cluster.isPrimary
  ? "primary"
  : `worker:${cluster.worker.id}`;

const prettyFormat = format.printf(({ level, message, timestamp, component, ...meta }) => {
  const color = LEVEL_COLORS[level] || "";
  const { service, pid, role, ...rest } = meta;

  const logObj = {
    timestamp,
    level: level.toUpperCase(),
    process: processRole,
    ...(component && { component }),
    message,
    ...rest,
  };

  const jsonStr = JSON.stringify(logObj, null, 2);
  return jsonStr.split("\n").map((line) => `${color}${line}${RESET}`).join("\n");
});

const getFormat = () => {
  const baseFormats = [
    format.timestamp({ format: "YYYY-MM-DDTHH:mm:ss.SSSZ" }),
    format.errors({ stack: true }),
  ];

  if (logFormat === "pretty") {
    return format.combine(...baseFormats, prettyFormat);
  }
  return format.combine(...baseFormats, format.json());
};

const logger = createLogger({
  level: process.env.LOG_LEVEL || "info",
  format: getFormat(),
  defaultMeta: {
    service: "todo-app",
    pid: process.pid,
    role: processRole,
  },
  transports: [new transports.Console()],
});

// Serialize args properly — objects get util.inspect, primitives stay as-is
const formatArgs = (...args) => args.map((a) =>
  typeof a === "object" && a !== null ? util.inspect(a, { depth: 4, colors: false }) : String(a)
).join(" ");

// Override console methods so third-party library output is also structured
console.log = (...args) => logger.info(formatArgs(...args), { component: "console" });
console.error = (...args) => logger.error(formatArgs(...args), { component: "console" });
console.warn = (...args) => logger.warn(formatArgs(...args), { component: "console" });

module.exports = logger;
