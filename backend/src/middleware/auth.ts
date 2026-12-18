import { and, eq } from 'drizzle-orm';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { getDatabase } from '../database/index.js';
import { projectMembers, users } from '../database/schema.js';
import { verifyAuthToken } from '../modules/auth/jwt.js';
import { AppError } from './errorHandler.js';

export type ProjectRole = 'Owner' | 'Admin' | 'Member' | 'Viewer';

export interface AuthenticatedUser {
  id: string;
  name: string;
  username: string;
  email: string;
  tokenVersion: number;
  avatarUrl: string | null;
  githubUsername: string | null;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthenticatedUser;
    projectRole?: ProjectRole;
    rawBody?: Buffer;
  }
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) {
    return {};
  }

  const cookies: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const rawValue = part.slice(eqIndex + 1).trim();
    try {
      cookies[key] = decodeURIComponent(rawValue);
    } catch {
      cookies[key] = rawValue;
    }
  }
  return cookies;
}

export function setAuthCookie(res: Response, token: string): void {
  res.cookie(env.COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
    maxAge: env.JWT_EXPIRES_IN_SECONDS * 1000,
  });
}

export function clearAuthCookie(res: Response): void {
  res.clearCookie(env.COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
  });
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[env.COOKIE_NAME];

    if (!token) {
      throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
    }

    const payload = verifyAuthToken(token);
    if (!payload) {
      throw new AppError('Invalid or expired session', 401, 'UNAUTHORIZED');
    }

    const db = getDatabase();
    const [user] = await db
      .select({
        id: users.id,
        name: users.name,
        username: users.username,
        email: users.email,
        tokenVersion: users.tokenVersion,
        avatarUrl: users.avatarUrl,
        githubUsername: users.githubUsername,
      })
      .from(users)
      .where(eq(users.id, payload.sub))
      .limit(1);

    if (!user || user.tokenVersion !== payload.ver) {
      throw new AppError('Session has been revoked', 401, 'UNAUTHORIZED');
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

const SAFE_HTTP_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Validates Origin or Referer against APP_ORIGIN on mutating requests
 * to defend cookie-authenticated endpoints against CSRF.
 */
export function requireCsrfOrigin(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  if (SAFE_HTTP_METHODS.has(req.method.toUpperCase())) {
    next();
    return;
  }

  let expectedOrigin: string;
  try {
    expectedOrigin = new URL(env.APP_ORIGIN).origin;
  } catch {
    next(new AppError('Server origin configuration is invalid', 500, 'INTERNAL_ERROR'));
    return;
  }

  const originHeader = req.headers.origin;
  if (typeof originHeader === 'string' && originHeader.length > 0) {
    if (originHeader !== expectedOrigin) {
      next(new AppError('Cross-origin mutation blocked by CSRF policy', 403, 'CSRF_FORBIDDEN'));
      return;
    }
    next();
    return;
  }

  const refererHeader = req.headers.referer;
  if (typeof refererHeader === 'string' && refererHeader.length > 0) {
    try {
      const refererOrigin = new URL(refererHeader).origin;
      if (refererOrigin !== expectedOrigin) {
        next(new AppError('Cross-origin mutation blocked by CSRF policy', 403, 'CSRF_FORBIDDEN'));
        return;
      }
    } catch {
      next(new AppError('Invalid Referer header', 403, 'CSRF_FORBIDDEN'));
      return;
    }
  }

  next();
}

export function requireProjectRole(allowedRoles: ProjectRole[]) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
      }

      const rawProjectId = req.params.projectId ?? req.params.id;
      if (!rawProjectId || typeof rawProjectId !== 'string') {
        throw new AppError('Project identifier is required', 400, 'BAD_REQUEST');
      }
      const projectId = z.string().uuid('Invalid project identifier format').parse(rawProjectId);

      const db = getDatabase();
      const [membership] = await db
        .select({ role: projectMembers.role })
        .from(projectMembers)
        .where(
          and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, req.user.id))
        )
        .limit(1);

      // Isolate non-members with 404 so project existence is not leaked
      if (!membership) {
        throw new AppError('Project not found', 404, 'NOT_FOUND');
      }

      const role = membership.role as ProjectRole;
      if (!allowedRoles.includes(role)) {
        throw new AppError('Insufficient project permissions', 403, 'FORBIDDEN');
      }

      req.projectRole = role;
      next();
    } catch (error) {
      next(error);
    }
  };
}
