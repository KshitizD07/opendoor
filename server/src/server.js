import http from 'node:http';
import app from './app.js';
import env from './config/env.js';
import logger from './utils/logger.js';
import { bootstrapDb, closeDb } from './db/index.js';
import { initSocketGateway } from './sockets/gateway.js';
import { startBackgroundJobs, stopBackgroundJobs } from './jobs/index.js';

const server = http.createServer(app);
let io = null;

async function start() {
  const { mode } = await bootstrapDb();
  logger.info(`Database mode active: ${mode}`);

  io = initSocketGateway(server);
  if (env.NODE_ENV !== 'test') {
    startBackgroundJobs();
  }

  server.listen(env.PORT, () => {
    logger.info(`Opendoor API Server running in ${env.NODE_ENV} mode on port ${env.PORT}`);
    logger.info(`Health check: http://localhost:${env.PORT}/api/v1/health`);
  });
}

start().catch((err) => {
  logger.error('Failed to start Opendoor API Server:', err);
  process.exit(1);
});

process.on('unhandledRejection', (err) => {
  logger.error('UNHANDLED REJECTION! Shutting down gracefully...', err);
  stopBackgroundJobs();
  if (io) io.close();
  server.close(async () => {
    await closeDb().catch(() => {});
    process.exit(1);
  });
});

process.on('uncaughtException', (err) => {
  logger.error('UNCAUGHT EXCEPTION! Shutting down...', err);
  stopBackgroundJobs();
  process.exit(1);
});

const handleShutdown = (signal) => {
  logger.info(`${signal} received. Closing HTTP server...`);
  stopBackgroundJobs();
  if (io) io.close();
  server.close(async () => {
    await closeDb().catch(() => {});
    logger.info('HTTP server closed.');
    process.exit(0);
  });
};

process.on('SIGTERM', () => handleShutdown('SIGTERM'));
process.on('SIGINT', () => handleShutdown('SIGINT'));

export default server;
