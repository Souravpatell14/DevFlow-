import { eq, or, sql } from 'drizzle-orm';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { getDatabase } from '../../database/index.js';
import { users } from '../../database/schema.js';
import { clearAuthCookie, setAuthCookie } from '../../middleware/auth.js';
import { AppError } from '../../middleware/errorHandler.js';
import { signAuthToken } from './jwt.js';
import { hashPassword, verifyPassword } from './password.js';

const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Username must be at least 3 characters')
  .max(30, 'Username must be at most 30 characters')
  .regex(/^[a-z0-9_]+$/, 'Username may contain only lowercase letters, numbers, and underscores');

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters');

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  username: usernameSchema,
  email: z.string().trim().toLowerCase().email('Please enter a valid email address'),
  password: passwordSchema,
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  username: usernameSchema.optional(),
  avatarUrl: z
    .string()
    .trim()
    .url('Avatar URL must be a valid URL')
    .nullable()
    .optional(),
  githubUsername: z
    .string()
    .trim()
    .max(39)
    .regex(/^[a-zA-Z0-9-]+$/, 'Invalid GitHub username format')
    .nullable()
    .optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: passwordSchema,
});

function sanitizeUser(user: {
  id: string;
  name: string;
  username: string;
  email: string;
  avatarUrl: string | null;
  githubUsername: string | null;
}) {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email,
    avatarUrl: user.avatarUrl,
    githubUsername: user.githubUsername,
  };
}

export async function register(req: Request, res: Response): Promise<void> {
  if (!env.ALLOW_PUBLIC_SIGNUP) {
    throw new AppError(
      'Public registration is disabled on this workspace. Please use a project invite link.',
      403,
      'SIGNUP_DISABLED'
    );
  }

  const input = registerSchema.parse(req.body);
  const db = getDatabase();

  const existing = await db
    .select({ id: users.id, email: users.email, username: users.username })
    .from(users)
    .where(or(eq(users.email, input.email), eq(users.username, input.username)))
    .limit(1);

  if (existing.length > 0) {
    const conflict = existing[0]!;
    if (conflict.email === input.email) {
      throw new AppError('An account with this email already exists', 409, 'EMAIL_CONFLICT');
    }
    throw new AppError('This @username is already taken', 409, 'USERNAME_CONFLICT');
  }

  const passwordHash = await hashPassword(input.password);

  const [created] = await db
    .insert(users)
    .values({
      name: input.name,
      username: input.username,
      email: input.email,
      passwordHash,
    })
    .returning({
      id: users.id,
      name: users.name,
      username: users.username,
      email: users.email,
      tokenVersion: users.tokenVersion,
      avatarUrl: users.avatarUrl,
      githubUsername: users.githubUsername,
    });

  if (!created) {
    throw new AppError('Failed to create user account', 500, 'INTERNAL_ERROR');
  }

  const token = signAuthToken(created.id, created.tokenVersion);
  setAuthCookie(res, token);

  res.status(201).json({ user: sanitizeUser(created) });
}

export async function login(req: Request, res: Response): Promise<void> {
  const input = loginSchema.parse(req.body);
  const db = getDatabase();

  const [user] = await db
    .select({
      id: users.id,
      name: users.name,
      username: users.username,
      email: users.email,
      passwordHash: users.passwordHash,
      tokenVersion: users.tokenVersion,
      avatarUrl: users.avatarUrl,
      githubUsername: users.githubUsername,
    })
    .from(users)
    .where(eq(users.email, input.email))
    .limit(1);

  if (!user) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const token = signAuthToken(user.id, user.tokenVersion);
  setAuthCookie(res, token);

  res.status(200).json({ user: sanitizeUser(user) });
}

export async function logout(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const db = getDatabase();
  await db
    .update(users)
    .set({
      tokenVersion: sql`${users.tokenVersion} + 1`,
      updatedAt: new Date(),
    })
    .where(eq(users.id, req.user.id));

  clearAuthCookie(res);
  res.status(200).json({ ok: true });
}

export async function getMe(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  res.status(200).json({ user: sanitizeUser(req.user) });
}

export async function updateProfile(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const input = updateProfileSchema.parse(req.body);
  const db = getDatabase();

  if (input.username && input.username !== req.user.username) {
    const [existingHandle] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, input.username))
      .limit(1);

    if (existingHandle) {
      throw new AppError('This @username is already taken', 409, 'USERNAME_CONFLICT');
    }
  }

  const [updated] = await db
    .update(users)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.username !== undefined ? { username: input.username } : {}),
      ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
      ...(input.githubUsername !== undefined ? { githubUsername: input.githubUsername } : {}),
      updatedAt: new Date(),
    })
    .where(eq(users.id, req.user.id))
    .returning({
      id: users.id,
      name: users.name,
      username: users.username,
      email: users.email,
      avatarUrl: users.avatarUrl,
      githubUsername: users.githubUsername,
    });

  if (!updated) {
    throw new AppError('User account not found', 404, 'NOT_FOUND');
  }

  res.status(200).json({ user: sanitizeUser(updated) });
}

export async function changePassword(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const input = changePasswordSchema.parse(req.body);
  const db = getDatabase();

  const [user] = await db
    .select({
      id: users.id,
      passwordHash: users.passwordHash,
      tokenVersion: users.tokenVersion,
    })
    .from(users)
    .where(eq(users.id, req.user.id))
    .limit(1);

  if (!user) {
    throw new AppError('User not found', 404, 'NOT_FOUND');
  }

  const valid = await verifyPassword(input.currentPassword, user.passwordHash);
  if (!valid) {
    throw new AppError('Current password is incorrect', 401, 'INVALID_CREDENTIALS');
  }

  const newHash = await hashPassword(input.newPassword);
  const nextTokenVersion = user.tokenVersion + 1;

  await db
    .update(users)
    .set({
      passwordHash: newHash,
      tokenVersion: nextTokenVersion,
      updatedAt: new Date(),
    })
    .where(eq(users.id, user.id));

  const newToken = signAuthToken(user.id, nextTokenVersion);
  setAuthCookie(res, newToken);

  res.status(200).json({ ok: true });
}
