import pino from 'pino';
import { app } from './app.js';
import { env } from './config/env.js';

const logger = pino();

app.listen(env.port, '0.0.0.0', () => {
  logger.info({ port: env.port }, 'Smart Inventory backend listening');
});
