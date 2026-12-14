import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import * as OpenApiValidator from 'express-openapi-validator';
import helmet from 'helmet';
import { env } from './config/env.js';
import { AppError } from './lib/errors.js';
import { sendData } from './lib/respond.js';
import { openApiBearerAuthHandler } from './middleware/auth.js';
import { errorHandler } from './middleware/error.js';
import {
  createAuthRateLimiter,
  createAuthRouter,
  type AuthRouterOptions,
} from './modules/auth/routes.js';
import { router as dashboardRouter } from './modules/dashboard/routes.js';
import { router as itemsRouter } from './modules/items/routes.js';
import {
  brandsRouter,
  categoriesRouter,
  locationsRouter,
  unitsRouter,
} from './modules/master-data/routes.js';
import { router as notificationsRouter } from './modules/notifications/routes.js';
import { router as reportsRouter } from './modules/reports/routes.js';
import { router as requestsRouter } from './modules/requests/routes.js';
import { router as settingsRouter } from './modules/settings/routes.js';
import { router as stockRouter } from './modules/stock/routes.js';
import { router as tasksRouter } from './modules/tasks/routes.js';
import { router as transfersRouter } from './modules/transfers/routes.js';
import { MAX_UPLOAD_BYTES } from './modules/uploads/service.js';
import { router as uploadsRouter } from './modules/uploads/routes.js';
import { router as usersRouter } from './modules/users/routes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const openApiSpecPath = path.resolve(__dirname, '../../docs/api/openapi.yaml');

export interface CreateAppOptions {
  authRateLimitMax?: number;
  authRateLimitWindowMs?: number;
}

export function createApp(options: CreateAppOptions = {}): express.Express {
  const app = express();

  const allowedOrigins = env.corsOrigin
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(helmet());
  app.use(
    cors({
      origin: allowedOrigins.length <= 1 ? (allowedOrigins[0] ?? env.corsOrigin) : allowedOrigins,
      credentials: true,
    }),
  );
  app.use(cookieParser());
  app.use(express.json());

  app.use(
    '/uploads',
    express.static(path.resolve(env.uploadDir), {
      fallthrough: true,
      index: false,
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      },
    }),
  );

  const authOptions: AuthRouterOptions = {
    authRateLimitMax: options.authRateLimitMax,
    authRateLimitWindowMs: options.authRateLimitWindowMs,
  };

  // Rate-limit /auth/refresh before OpenAPI response validation since /auth/refresh
  // in openapi.yaml only declares 200 and 401 response schemas.
  app.use('/api/v1/auth/refresh', createAuthRateLimiter(authOptions));

  // Support R1 (`GET /locations?purpose=destination`) while keeping strict OpenAPI query
  // validation active on all other endpoints without modifying frozen docs/api/openapi.yaml.
  app.get('/api/v1/locations', (req, _res, next) => {
    const purpose = req.query.purpose;
    if (purpose !== undefined) {
      if (purpose !== 'destination') {
        next(
          new AppError(400, 'VALIDATION_ERROR', 'Invalid purpose query parameter', [
            { field: 'purpose', message: 'Supported value: destination' },
          ]),
        );
        return;
      }
      req.locationPurpose = 'destination';
      delete req.query.purpose;
    }
    next();
  });

  app.use(
    OpenApiValidator.middleware({
      apiSpec: openApiSpecPath,
      validateRequests: true,
      validateResponses: env.nodeEnv !== 'production',
      fileUploader: {
        limits: {
          fileSize: MAX_UPLOAD_BYTES,
        },
      },
      validateSecurity: {
        handlers: {
          bearerAuth: openApiBearerAuthHandler,
        },
      },
    }),
  );

  app.get('/api/v1/health', (_req, res) => {
    sendData(res, { status: 'ok' });
  });

  app.use('/api/v1/auth', createAuthRouter(authOptions));
  app.use('/api/v1/users', usersRouter);
  app.use('/api/v1/locations', locationsRouter);
  app.use('/api/v1/categories', categoriesRouter);
  app.use('/api/v1/brands', brandsRouter);
  app.use('/api/v1/units', unitsRouter);
  app.use('/api/v1/items', itemsRouter);
  app.use('/api/v1/stock', stockRouter);
  app.use('/api/v1/uploads', uploadsRouter);
  app.use('/api/v1/requests', requestsRouter);
  app.use('/api/v1/transfers', transfersRouter);
  app.use('/api/v1/tasks', tasksRouter);
  app.use('/api/v1/notifications', notificationsRouter);
  app.use('/api/v1/dashboard', dashboardRouter);
  app.use('/api/v1/reports', reportsRouter);
  app.use('/api/v1/settings', settingsRouter);

  app.use(errorHandler);

  return app;
}

export const app = createApp();
