import { app } from './app.js';
import { env } from './config/env.js';
import { prisma } from './lib/db.js';
import { logger } from './lib/logger.js';

const server = app.listen(env.port, '0.0.0.0', () => {
  logger.info({ port: env.port }, 'Smart Inventory backend listening');
});

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  logger.info({ signal }, 'Graceful shutdown initiated');

  const forceExitTimer = setTimeout(() => {
    logger.error({ signal }, 'Graceful shutdown timed out, forcing exit');
    process.exit(1);
  }, 10_000);
  forceExitTimer.unref();

  try {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    await prisma.$disconnect();
    clearTimeout(forceExitTimer);
    logger.info({ signal }, 'Graceful shutdown completed');
    process.exit(0);
  } catch (err) {
    logger.error({ err, signal }, 'Error during graceful shutdown');
    process.exit(1);
  }
}

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('unhandledRejection', (reason) => {
  logger.error({ reason }, 'Unhandled promise rejection');
});

process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'Uncaught exception');
  void shutdown('uncaughtException');
});
