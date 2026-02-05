# Todo App

A production-ready Node.js CRUD API for managing todos, built for high throughput (~500K requests/minute) with clustering, Redis caching, and Kubernetes deployment.

## Tech Stack

- **Runtime**: Node.js with cluster mode (1 worker per CPU core)
- **Framework**: Express 5
- **Database**: MongoDB (Mongoose)
- **Cache**: Redis (ioredis)
- **Logging**: Winston (structured JSON)

## Project Structure

```
index.js                          # Entry point: cluster mode, DB/Redis connect
src/
  app.js                          # Express app (middleware, routes)
  config/
    db.js                         # MongoDB connection with pooling
    redis.js                      # Redis connection pool
    logger.js                     # Winston logger (pretty/json formats)
    shutdown.js                   # Graceful shutdown handler
  routes/
    todoRoutes.js                 # Route definitions
  controllers/
    todoController.js             # HTTP request/response handling
  services/
    todoService.js                # Business logic, Redis caching
  repositories/
    todoRepository.js             # Mongoose data access
  models/
    todo.js                       # Mongoose schema
  middlewares/
    requestLogger.js              # Request logging with request ID
    errorHandler.js               # Centralized error handling
Dockerfile                        # Multi-stage build (node:20-alpine)
k8s/
  deployment.yaml                 # 3 replicas, health probes, resource limits
  service.yaml                    # LoadBalancer on port 80
```

## Getting Started

### Prerequisites

- Node.js 20+
- MongoDB
- Redis

### Installation

```bash
npm install
```

### Configuration

Copy `.env.example` to `.env` and update values:

```bash
cp .env.example .env
```

### Environment Variables

| Variable             | Default                           | Description                          |
| -------------------- | --------------------------------- | ------------------------------------ |
| `PORT`               | `3000`                            | Server port                          |
| `NODE_ENV`           | `development`                     | `development` or `production`        |
| `MONGO_URI`          | `mongodb://localhost:27017/todos` | MongoDB connection string            |
| `MONGO_POOL_SIZE`    | `50`                              | Max MongoDB connections per worker   |
| `REDIS_URL`          | `redis://localhost:6379`          | Redis connection string              |
| `REDIS_POOL_SIZE`    | `10`                              | Redis connections per worker         |
| `MAX_WORKER_RETRIES` | `3`                               | Worker crash retries before shutdown |
| `LOG_LEVEL`          | `info`                            | `error`, `warn`, `info`, or `debug`  |
| `LOG_FORMAT`         | `pretty` (dev) / `json` (prod)    | Log output format                    |

### Running

```bash
# Development (auto-restart on changes)
npm run dev

# Production
npm start
```

## API Endpoints

| Method   | Endpoint     | Description       | Body                                  |
| -------- | ------------ | ----------------- | ------------------------------------- |
| `GET`    | `/health`    | Health check      | -                                     |
| `GET`    | `/todos`     | List all todos    | -                                     |
| `GET`    | `/todos/:id` | Get a single todo | -                                     |
| `POST`   | `/todos`     | Create a todo     | `{"title": "..."}`                    |
| `PUT`    | `/todos/:id` | Update a todo     | `{"title": "...", "completed": true}` |
| `DELETE` | `/todos/:id` | Delete a todo     | -                                     |

### Response Codes

| Code  | Meaning                     |
| ----- | --------------------------- |
| `200` | Success                     |
| `201` | Created                     |
| `400` | Bad request (missing title) |
| `404` | Todo not found              |
| `500` | Internal server error       |

### Example Usage

```bash
# Create
curl -X POST http://localhost:3000/todos \
  -H "Content-Type: application/json" \
  -d '{"title": "Buy groceries"}'

# List all
curl http://localhost:3000/todos

# Get by ID
curl http://localhost:3000/todos/<id>

# Update
curl -X PUT http://localhost:3000/todos/<id> \
  -H "Content-Type: application/json" \
  -d '{"completed": true}'

# Delete
curl -X DELETE http://localhost:3000/todos/<id>
```

## Architecture

### Request Flow

```
HTTP Request → requestLogger → Route → Controller → Service → Repository → MongoDB
                                                       ↕
                                                     Redis Cache
```

Every request is assigned a `requestId` (UUID) that is logged across all layers for end-to-end tracing. The ID is returned in the `x-request-id` response header and can also be passed via the `x-request-id` request header.

### Cluster Mode

The primary process forks one worker per CPU core. Each worker runs an independent Express server sharing the same port. If a worker crashes, the primary restarts it up to `MAX_WORKER_RETRIES` times before shutting down entirely.

### Redis Caching

| Operation           | Cache Behavior                                               |
| ------------------- | ------------------------------------------------------------ |
| `GET /todos`        | Read from `todos:all` cache (60s TTL), fallback to MongoDB   |
| `GET /todos/:id`    | Read from `todos:{id}` cache (60s TTL), fallback to MongoDB  |
| `POST /todos`       | Write to MongoDB, invalidate `todos:all`                     |
| `PUT /todos/:id`    | Write to MongoDB, invalidate `todos:all` and `todos:{id}`    |
| `DELETE /todos/:id` | Delete from MongoDB, invalidate `todos:all` and `todos:{id}` |

### Connection Pooling

| Service | Pool Size     | Notes                                     |
| ------- | ------------- | ----------------------------------------- |
| MongoDB | 50 per worker | Min 10 warm connections, 30s idle timeout |
| Redis   | 10 per worker | Round-robin distribution across clients   |

Effective total = pool size x number of CPU cores.

### Graceful Shutdown

Triggered by `SIGINT`, `SIGTERM`, unhandled promise rejections, or uncaught exceptions:

1. Stop accepting new HTTP connections
2. Close MongoDB connections
3. Close all Redis pool connections
4. Exit process

The primary process forwards signals to all workers and force-exits after 5 seconds.

## Logging

All logs are structured JSON with Winston. The format is configurable via `LOG_FORMAT`:

### `pretty` (default in development)

Colorized, pretty-printed JSON in the terminal:

```json
{
  "timestamp": "2026-02-05T01:08:05.243+05:30",
  "level": "INFO",
  "process": "worker:1",
  "component": "http",
  "message": "Incoming request",
  "requestId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "method": "POST",
  "url": "/todos"
}
```

### `json` (default in production)

Single-line JSON for Kibana/ELK ingestion:

```
{"level":"info","message":"Incoming request","service":"todo-app","pid":12345,"timestamp":"2026-02-05T01:08:05.243+05:30","component":"http","requestId":"a1b2c3d4","method":"POST","url":"/todos"}
```

### Log Components

| Component    | Layer      | What it logs                                 |
| ------------ | ---------- | -------------------------------------------- |
| `http`       | Middleware | Incoming requests, response status, duration |
| `controller` | Controller | Handler invocation with parameters           |
| `service`    | Service    | Cache hits/misses, cache invalidation        |
| `repository` | Repository | Database operations                          |
| `mongodb`    | Config     | Connection status, pool size                 |
| `redis`      | Config     | Connection status, pool readiness            |
| `shutdown`   | Config     | Shutdown sequence steps                      |
| `process`    | Config     | Unhandled rejections, uncaught exceptions    |

### Request Tracing

Filter logs by `requestId` in Kibana to trace a request across all layers:

```
http        → Incoming request        requestId=abc-123
controller  → createTodo called       requestId=abc-123
service     → createTodo              requestId=abc-123
repository  → create                  requestId=abc-123
service     → cache invalidated       requestId=abc-123
http        → Request completed       requestId=abc-123  status=201  durationMs=12.45
```

## Docker

### Build

```bash
docker build -t todo-app .
```

### Run

```bash
docker run -p 3000:3000 \
  -e MONGO_URI=mongodb://host:27017/todos \
  -e REDIS_URL=redis://host:6379 \
  todo-app
```

## Kubernetes

### Deploy

Create secrets first:

```bash
kubectl create secret generic todo-secrets \
  --from-literal=MONGO_URI=mongodb://host:27017/todos \
  --from-literal=REDIS_URL=redis://host:6379
```

Apply manifests:

```bash
kubectl apply -f k8s/
```

### What's Included

- **Deployment**: 3 replicas, 250m-500m CPU, 256Mi-512Mi memory per pod
- **Health probes**: Readiness (5s delay, 10s interval) and liveness (10s delay, 15s interval) on `/health`
- **Service**: LoadBalancer exposing port 80 → 3000

## Todo Schema

```javascript
{
  _id: ObjectId,          // Auto-generated
  title: String,          // Required
  completed: Boolean,     // Default: false
  createdAt: DateTime,    // Auto-generated
  updatedAt: DateTime     // Auto-updated
}
```

## Scaling Strategy

This app is designed for high throughput. Here's how each layer contributes:

### Cluster Mode — CPU Utilization

Node.js is single-threaded. Without clustering, one core handles everything.

```
Without cluster:  1 core  → ~2,000 req/s (bottleneck)
With cluster:     4 cores → ~8,000 req/s
                  8 cores → ~16,000 req/s
```

Each CPU core gets its own worker process running an independent Express server. The OS kernel distributes incoming connections across workers automatically.

```
Client requests → Port 3000
                    ├── Worker 1 (PID 1001)
                    ├── Worker 2 (PID 1002)
                    ├── Worker 3 (PID 1003)
                    └── Worker 4 (PID 1004)
```

> **Note:** The ~2,000 req/s per worker is a rough estimate for a typical Express API with DB calls. Actual numbers depend on hardware, payload size, and DB latency. Always verify with load testing (see below).

### Redis Caching — Avoiding DB Hits

Most traffic is reads. Without caching, every read hits MongoDB. With caching:

```
Without cache:  Client → Express → MongoDB (disk I/O, ~5-20ms)
With cache:     Client → Express → Redis (in-memory, ~0.5-1ms)
```

With a 60s TTL, if 500K requests come in a minute for the same data, only **1 request** hits MongoDB. The other 499,999 are served from Redis in under 1ms.

```
500K requests/min
  └── ~450K served by Redis     (~0.5ms each, cache hits)
  └── ~50K hit MongoDB          (~5ms each, cache misses)
```

### Connection Pooling — No Connection Overhead

Without pooling, each request opens a TCP connection, authenticates, runs the query, then closes. With pooling, connections are reused:

```
Without pool:  connect + auth + query + close = ~25ms per request
With pool:     query only                     = ~2ms per request
```

4 workers × 50 MongoDB connections = 200 concurrent database operations.

### Kubernetes — Horizontal Scaling

Cluster mode scales **vertically** (more cores on one machine). K8s scales **horizontally** (more pods across machines).

```
1 Pod  (4 cores, cluster mode)  → ~8,000 req/s
3 Pods (K8s deployment)         → ~24,000 req/s
10 Pods (auto-scaled)           → ~80,000 req/s
```

With a Horizontal Pod Autoscaler (HPA), K8s can automatically add pods when CPU usage crosses a threshold.

```
  ┌─────────────────────────────────────────────┐
  │ Pod (4 CPU cores)                           │
  │                                             │
  │  Worker 1 ──┐                               │
  │  Worker 2 ──┤── Redis Pool (10 conn each)   │
  │  Worker 3 ──┤── Mongo Pool (50 conn each)   │
  │  Worker 4 ──┘                               │
  │                                             │
  │  Throughput: ~8,000 req/s                   │
  └─────────────────────────────────────────────┘

  For 500K req/min with headroom → 2-3 pods
```

### What Each Layer Solves

| Bottleneck                | Solution                     | Impact                               |
| ------------------------- | ---------------------------- | ------------------------------------ |
| Single-threaded Node.js   | Cluster mode (1 worker/core) | Linear throughput scaling with cores |
| Repeated DB reads         | Redis cache (60s TTL)        | 10-20x faster reads                  |
| Connection setup overhead | Connection pooling           | ~10x less latency per query          |
| Single machine limit      | K8s horizontal scaling       | Linear scaling with pods             |
| Slow JSON parsing         | Mongoose `.lean()` queries   | Skips document overhead              |

### Factors That Affect Throughput

Actual requests/second per worker varies based on:

| Factor                      | Impact                                    |
| --------------------------- | ----------------------------------------- |
| Request payload size        | Larger JSON = more serialization time     |
| DB query complexity         | Simple `findById` vs aggregation pipeline |
| Cache hit ratio             | Redis (~0.5ms) vs MongoDB (~5-20ms)       |
| Response size               | 1 todo vs 10,000 todos                    |
| Middleware chain length     | Each middleware adds overhead             |
| CPU speed                   | Faster cores = more req/s                 |
| Network latency to DB/Redis | Local vs remote instances                 |

**Never assume throughput numbers — always load test your specific setup.**

### Limitations

- **Write-heavy workloads** — caching helps reads, not writes. For write-heavy, you'd need MongoDB sharding or a message queue.
- **WebSocket/real-time** — this is a REST API. For real-time, add Socket.io or SSE.
- **Rate limiting** — no rate limiter built in. Add one at the API gateway or as middleware.
- **Database sharding** — MongoDB is a single instance. At true scale, you'd need replica sets and sharding.

## Load Testing

Use load testing to measure actual throughput for your hardware and configuration.

### Using autocannon

```bash
# Install
npm install -g autocannon

# Basic test — 100 concurrent connections for 30 seconds
autocannon -c 100 -d 30 http://localhost:3000/todos

# Test a specific endpoint
autocannon -c 100 -d 30 http://localhost:3000/todos/<id>

# Test POST endpoint
autocannon -c 50 -d 30 -m POST \
  -H "Content-Type=application/json" \
  -b '{"title":"Load test todo"}' \
  http://localhost:3000/todos

# Higher concurrency stress test
autocannon -c 500 -d 60 http://localhost:3000/todos
```

### Using k6

```bash
# Install k6: https://k6.io/docs/getting-started/installation/
```

Create `loadtest.js`:

```javascript
import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  stages: [
    { duration: "30s", target: 100 }, // ramp up to 100 users
    { duration: "1m", target: 500 }, // ramp up to 500 users
    { duration: "30s", target: 0 }, // ramp down
  ],
  thresholds: {
    http_req_duration: ["p(95)<100"], // 95% of requests under 100ms
    http_req_failed: ["rate<0.01"], // less than 1% failure rate
  },
};

export default function () {
  const res = http.get("http://localhost:3000/todos");
  check(res, {
    "status is 200": (r) => r.status === 200,
  });
  sleep(0.1);
}
```

Run:

```bash
k6 run loadtest.js
```

### What to Look For

| Metric          | What it tells you                                        |
| --------------- | -------------------------------------------------------- |
| **Req/sec**     | Your actual throughput — use this to calculate pod count |
| **Latency p50** | Median response time — what most users experience        |
| **Latency p99** | Tail latency — worst case for 1 in 100 requests          |
| **Error rate**  | Percentage of failed requests under load                 |
| **Throughput**  | Bytes/sec transferred — watch for bandwidth limits       |

### Calculating Pod Count

After load testing, use this formula:

```
Required req/s = 500,000 / 60 = 8,333 req/s

Measured req/s per pod = (your autocannon result)

Pods needed = Required req/s / Measured req/s per pod
            = 8,333 / (your result)

Add 30-50% headroom for traffic spikes.
```

## Regeneration Prompt

Use the following prompt with an AI assistant to regenerate this entire codebase from scratch:

```
Create a production-ready Node.js CRUD REST API for managing todos, designed to handle ~500K requests/minute. Use the following specifications:

**Tech Stack**: Express 5, MongoDB (Mongoose), Redis (ioredis), Winston logger, dotenv.

**Layered Architecture** with strict separation:
- routes/ → controllers/ → services/ → repositories/ → models/
- src/app.js for Express app setup (separate from server startup)
- index.js as entry point with cluster mode and DB/Redis connection

**Cluster Mode**:
- Use Node.js cluster module to fork 1 worker per CPU core
- Primary process monitors workers and restarts on crash
- Configurable MAX_WORKER_RETRIES — if exceeded, primary shuts down entirely (no infinite restart loops)
- isShuttingDown flag to prevent worker respawn during SIGINT/SIGTERM

**MongoDB Connection Pooling**:
- Configurable maxPoolSize (default 50), minPoolSize 10
- maxIdleTimeMS 30s, socketTimeoutMS 45s

**Redis Connection Pool**:
- Lazy connection using lazyConnect: true — no connections at require() time
- Explicit async connect() function called during startup
- Configurable pool size (default 10), round-robin client distribution
- retryStrategy: max 3 attempts then stop (return null)
- quitAll() function to close entire pool on shutdown

**Redis Caching Strategy**:
- GET endpoints: read-through cache with 60s TTL (keys: todos:all, todos:{id})
- Write endpoints (POST/PUT/DELETE): write to MongoDB then invalidate relevant cache keys

**Graceful Shutdown** (src/config/shutdown.js):
- Handle SIGINT, SIGTERM, unhandledRejection, uncaughtException
- isShuttingDown guard to prevent double shutdown
- Shutdown order: close HTTP server → close MongoDB → close Redis pool → exit
- Primary process forwards signals to workers with 5s force-exit timeout

**Structured Logging** (Winston):
- Two configurable formats via LOG_FORMAT env var:
  - "pretty": colorized pretty-printed JSON for development (color-coded by level: green=info, yellow=warn, red=error, cyan=debug). Include process tag (primary/worker:N) inside the JSON object
  - "json": single-line JSON for production/Kibana/ELK
- Auto-selects format based on NODE_ENV (pretty for development, json for production)
- Override console.log/error/warn to route through Winston using util.inspect for objects
- Configurable LOG_LEVEL (error/warn/info/debug)
- defaultMeta: service name, pid, role (primary/worker:N)

**Request Logging Middleware**:
- Generate requestId (UUID) per request, or accept from x-request-id header
- Return requestId in x-request-id response header
- Log incoming request (method, url, ip, userAgent) and response (status, durationMs, contentLength)
- Log level based on status code: info for 2xx, warn for 4xx, error for 5xx

**Request Flow Tracing**:
- Pass requestId from controller → service → repository as a function parameter
- Log at info level in every layer with component tag (controller, service, repository)
- Service logs should include cache hit/miss and cache invalidation events
- Repository logs should include the MongoDB operation name

**Error Handling**:
- Centralized error handler middleware logging method, url, status, error message, stack trace
- Component tag "http" for request errors

**Health Check**: GET /health returning { status: "ok" }

**API Endpoints** (prefix /todos):
- GET / — list all todos
- GET /:id — get by ID
- POST / — create (requires title in body)
- PUT /:id — update (title and/or completed)
- DELETE /:id — delete

**Todo Model** (Mongoose): title (String, required), completed (Boolean, default false), timestamps enabled

**Docker**: Multi-stage Dockerfile using node:20-alpine. Stage 1: npm ci --only=production. Stage 2: copy node_modules + source. Expose 3000.

**Kubernetes**: deployment.yaml (3 replicas, resource requests 250m/256Mi, limits 500m/512Mi, readiness+liveness probes on /health, secrets for MONGO_URI and REDIS_URL) and service.yaml (LoadBalancer port 80 → 3000).

**Environment Variables** (all configurable via .env with dotenv quiet mode):
PORT, NODE_ENV, MONGO_URI, MONGO_POOL_SIZE, REDIS_URL, REDIS_POOL_SIZE, MAX_WORKER_RETRIES, LOG_LEVEL, LOG_FORMAT

Create .env and .env.example with documented options. Add .dockerignore. Include nodemon as devDependency with npm run dev script.
```
