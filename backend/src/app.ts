import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import * as OpenApiValidator from 'express-openapi-validator';
import helmet from 'helmet';
import { env } from './config/env.js';
import { sendData } from './lib/respond.js';
import { errorHandler } from './middleware/error.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const openApiSpecPath = path.resolve(__dirname, '../../docs/api/openapi.yaml');

export function createApp(): express.Express {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.corsOrigin,
      credentials: true,
    }),
  );
  app.use(cookieParser());
  app.use(express.json());

  app.use(
    OpenApiValidator.middleware({
      apiSpec: openApiSpecPath,
      validateRequests: true,
      validateResponses: env.nodeEnv !== 'production',
    }),
  );

  app.get('/api/v1/health', (_req, res) => {
    sendData(res, { status: 'ok' });
  });

  app.use(errorHandler);

  return app;
}

export const app = createApp();
