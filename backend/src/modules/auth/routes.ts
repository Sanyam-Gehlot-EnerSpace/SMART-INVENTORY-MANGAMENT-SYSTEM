import { Router, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../../config/env.js';
import { sendData } from '../../lib/respond.js';
import { authenticate } from '../../middleware/auth.js';
import { PostgresRateLimitStore } from '../../middleware/rate-limit-store.js';
import { serializeUser } from '../users/serializer.js';
import * as authService from './service.js';

const REFRESH_COOKIE_NAME = 'refreshToken';

function getRefreshCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: env.nodeEnv === 'production',
    path: '/api/v1/auth',
    maxAge: env.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
  };
}

function isMobileClient(req: Request): boolean {
  return req.header('X-Client') === 'mobile';
}

function extractRefreshToken(req: Request): string | undefined {
  const bodyToken =
    typeof req.body === 'object' && req.body !== null
      ? (req.body as Record<string, unknown>).refreshToken
      : undefined;
  if (typeof bodyToken === 'string' && bodyToken.length > 0) {
    return bodyToken;
  }
  const cookieToken = req.cookies?.[REFRESH_COOKIE_NAME] as unknown;
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }
  return undefined;
}

export interface AuthRouterOptions {
  authRateLimitMax?: number;
  authRateLimitWindowMs?: number;
}

export function createAuthRateLimiter(options: AuthRouterOptions = {}) {
  return rateLimit({
    windowMs: options.authRateLimitWindowMs ?? 15 * 60 * 1000,
    limit: options.authRateLimitMax ?? (env.nodeEnv === 'test' ? 1000 : 20),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    store: new PostgresRateLimitStore('auth'),
    validate: { singleCount: false },
    handler: (_req: Request, res: Response) => {
      res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many requests, please try again later',
          details: [],
        },
      });
    },
  });
}

export function createAuthRouter(options: AuthRouterOptions = {}): Router {
  const router = Router();

  const loginLimiter = createAuthRateLimiter(options);

  router.post('/login', loginLimiter, async (req, res, next) => {
    try {
      const { identifier, password } = req.body as { identifier: string; password: string };
      const result = await authService.login({
        identifier,
        password,
        device: req.header('user-agent'),
        ip: req.ip,
      });

      if (result.requiresTwoFactor) {
        sendData(res, {
          requiresTwoFactor: true,
          challengeToken: result.challengeToken,
        });
        return;
      }

      if (isMobileClient(req)) {
        sendData(res, {
          accessToken: result.accessToken,
          refreshToken: result.refreshToken,
          user: result.user,
          requiresTwoFactor: false,
        });
        return;
      }

      res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getRefreshCookieOptions());
      sendData(res, {
        accessToken: result.accessToken,
        user: result.user,
        requiresTwoFactor: false,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/login/2fa', loginLimiter, async (req, res, next) => {
    try {
      const { challengeToken, code } = req.body as {
        challengeToken: string;
        code: string;
      };
      const result = await authService.verifyTwoFactorLogin({
        challengeToken,
        code,
        device: req.header('user-agent'),
        ip: req.ip,
      });

      if (isMobileClient(req)) {
        sendData(res, {
          accessToken: result.accessToken,
          refreshToken: result.refreshToken,
          user: result.user,
        });
        return;
      }

      res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getRefreshCookieOptions());
      sendData(res, {
        accessToken: result.accessToken,
        user: result.user,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/refresh', async (req, res, next) => {
    try {
      const rawRefreshToken = extractRefreshToken(req);
      const result = await authService.refresh({
        rawRefreshToken,
        device: req.header('user-agent'),
      });

      if (isMobileClient(req)) {
        sendData(res, {
          accessToken: result.accessToken,
          refreshToken: result.refreshToken,
        });
        return;
      }

      res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getRefreshCookieOptions());
      sendData(res, {
        accessToken: result.accessToken,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout', authenticate, async (req, res, next) => {
    try {
      const rawRefreshToken = extractRefreshToken(req);
      await authService.logout({
        userId: req.user!.id,
        rawRefreshToken,
        device: req.header('user-agent'),
        ip: req.ip,
      });

      res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/v1/auth' });
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', authenticate, (req, res) => {
    sendData(res, serializeUser(req.user!));
  });

  router.patch('/me/preferences', authenticate, async (req, res, next) => {
    try {
      const { theme } = (req.body ?? {}) as { theme?: unknown };
      const updated = await authService.updatePreferences({
        userId: req.user!.id,
        theme,
        device: req.header('user-agent'),
        ip: req.ip,
      });
      sendData(res, updated);
    } catch (err) {
      next(err);
    }
  });

  router.post('/change-password', authenticate, async (req, res, next) => {
    try {
      const { currentPassword, newPassword } = req.body as {
        currentPassword: string;
        newPassword: string;
      };
      await authService.changePassword({
        userId: req.user!.id,
        currentPassword,
        newPassword,
        device: req.header('user-agent'),
        ip: req.ip,
      });
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  router.post('/2fa/setup', authenticate, async (req, res, next) => {
    try {
      const result = await authService.setupTwoFactor({
        userId: req.user!.id,
      });
      sendData(res, result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/2fa/enable', authenticate, async (req, res, next) => {
    try {
      const { code } = req.body as { code: string };
      const result = await authService.enableTwoFactor({
        userId: req.user!.id,
        code,
        device: req.header('user-agent'),
        ip: req.ip,
      });
      sendData(res, result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/2fa/disable', authenticate, async (req, res, next) => {
    try {
      const { password, code } = req.body as {
        password: string;
        code: string;
      };
      await authService.disableTwoFactor({
        userId: req.user!.id,
        password,
        code,
        device: req.header('user-agent'),
        ip: req.ip,
      });
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  return router;
}

export const router = createAuthRouter();
