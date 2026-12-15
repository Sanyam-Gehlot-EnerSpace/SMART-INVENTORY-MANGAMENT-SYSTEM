import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import type { AuthUser } from '../lib/types.js';
import { normalizePermissions } from '../modules/users/serializer.js';

export interface AccessTokenPayload {
  sub: string;
  role: string;
  sessionVersion: number;
}

const PASSWORD_CHANGE_EXEMPT_PATHS = new Set([
  '/api/v1/auth/me',
  '/api/v1/auth/change-password',
  '/api/v1/auth/logout',
  '/api/v1/health',
]);

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateRefreshToken(): string {
  return `rt_${crypto.randomBytes(32).toString('hex')}`;
}

export function signAccessToken(user: {
  id: string;
  role: string;
  sessionVersion: number;
}): string {
  const payload: AccessTokenPayload = {
    sub: user.id,
    role: user.role,
    sessionVersion: user.sessionVersion,
  };
  return jwt.sign(payload, env.jwtSecret, {
    expiresIn: env.jwtAccessTtl as jwt.SignOptions['expiresIn'],
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, env.jwtSecret);
  if (
    typeof decoded !== 'object' ||
    decoded === null ||
    typeof decoded.sub !== 'string' ||
    typeof decoded.sessionVersion !== 'number' ||
    'purpose' in decoded
  ) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Missing or invalid access token');
  }
  return decoded as AccessTokenPayload;
}

export function signTwoFactorChallengeToken(user: {
  id: string;
  sessionVersion: number;
}): string {
  return jwt.sign(
    {
      sub: user.id,
      sessionVersion: user.sessionVersion,
      purpose: '2fa_challenge',
    },
    env.jwtSecret,
    { expiresIn: '5m' },
  );
}

export function verifyTwoFactorChallengeToken(token: string): {
  sub: string;
  sessionVersion: number;
} {
  let decoded: unknown;
  try {
    decoded = jwt.verify(token, env.jwtSecret);
  } catch {
    throw new AppError(401, 'UNAUTHENTICATED', 'Invalid or expired two-factor challenge');
  }
  if (
    typeof decoded !== 'object' ||
    decoded === null ||
    !('purpose' in decoded) ||
    decoded.purpose !== '2fa_challenge' ||
    !('sub' in decoded) ||
    typeof decoded.sub !== 'string' ||
    !('sessionVersion' in decoded) ||
    typeof decoded.sessionVersion !== 'number'
  ) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Invalid or expired two-factor challenge');
  }
  return { sub: decoded.sub, sessionVersion: decoded.sessionVersion };
}

function normalizePath(req: Request): string {
  const raw = req.originalUrl.split('?')[0] ?? req.path;
  return raw.length > 1 && raw.endsWith('/') ? raw.slice(0, -1) : raw;
}

export function assertPasswordChangeCompleted(req: Request, user: AuthUser): void {
  if (!user.mustChangePassword) {
    return;
  }
  const normalizedPath = normalizePath(req);
  if (PASSWORD_CHANGE_EXEMPT_PATHS.has(normalizedPath)) {
    return;
  }
  req.authErrorCode = 'PASSWORD_CHANGE_REQUIRED';
  throw new AppError(
    403,
    'PASSWORD_CHANGE_REQUIRED',
    'Password change required before accessing this resource',
  );
}

export async function authenticateRequest(req: Request): Promise<AuthUser> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Missing or invalid access token');
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Missing or invalid access token');
  }

  let payload: AccessTokenPayload;
  try {
    payload = verifyAccessToken(token);
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError(401, 'UNAUTHENTICATED', 'Missing or invalid access token');
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: payload.sub },
    include: {
      userLocations: {
        select: { locationId: true },
      },
    },
  });

  if (
    !dbUser ||
    dbUser.status !== 'ACTIVE' ||
    dbUser.sessionVersion !== payload.sessionVersion
  ) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Session is no longer active');
  }

  const authUser: AuthUser = {
    id: dbUser.id,
    name: dbUser.name,
    email: dbUser.email,
    phone: dbUser.phone,
    role: dbUser.role,
    status: dbUser.status,
    mustChangePassword: dbUser.mustChangePassword,
    twoFactorEnabled: dbUser.twoFactorEnabled,
    theme: dbUser.theme,
    permissions: normalizePermissions(dbUser.permissions),
    locationIds: dbUser.userLocations.map((ul) => ul.locationId),
    sessionVersion: dbUser.sessionVersion,
  };

  req.user = authUser;
  assertPasswordChangeCompleted(req, authUser);

  return authUser;
}

export async function openApiBearerAuthHandler(req: Request): Promise<boolean> {
  try {
    await authenticateRequest(req);
    return true;
  } catch (err) {
    if (err instanceof AppError) {
      const securityError = new Error(err.message) as Error & { status?: number };
      securityError.status = err.statusCode;
      throw securityError;
    }
    const fallback = new Error('Missing or invalid access token') as Error & { status?: number };
    fallback.status = 401;
    throw fallback;
  }
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (req.user) {
      assertPasswordChangeCompleted(req, req.user);
      next();
      return;
    }
    await authenticateRequest(req);
    next();
  } catch (err) {
    next(err);
  }
}
