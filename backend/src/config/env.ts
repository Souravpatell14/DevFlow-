import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '..', '..');
const repoRoot = path.resolve(backendRoot, '..');

// Load root .env first, then allow backend/.env to override if present
const rootEnvPath = path.join(repoRoot, '.env');
const backendEnvPath = path.join(backendRoot, '.env');

if (fs.existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
}
if (fs.existsSync(backendEnvPath)) {
  dotenv.config({ path: backendEnvPath, override: true });
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  APP_ORIGIN: z.string().trim().min(1).default('http://localhost:5173'),
  PGLITE_DATA_DIR: z.string().trim().min(1).default('./data/pglite'),
  ALLOW_PUBLIC_SIGNUP: z
    .enum(['true', 'false'])
    .optional()
    .default('true')
    .transform((v) => v === 'true'),
  JWT_SECRET: z.string().trim().optional().default(''),
  JWT_EXPIRES_IN_SECONDS: z.coerce.number().int().positive().default(60 * 60 * 24 * 7),
  ENCRYPTION_KEY: z.string().trim().optional().default(''),
  GEMINI_API_KEY: z.string().trim().optional().default(''),
  GEMINI_MODEL: z.string().trim().optional().default('gemini-3.8-flash'),
  AI_DAILY_USER_QUOTA: z.coerce.number().int().positive().default(50),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const rawEnv = parsed.data;

if (rawEnv.NODE_ENV === 'production') {
  if (rawEnv.JWT_SECRET.length < 32) {
    console.error('JWT_SECRET must be at least 32 characters in production.');
    process.exit(1);
  }
  if (rawEnv.ENCRYPTION_KEY.length < 32) {
    console.error('ENCRYPTION_KEY must be at least 32 characters in production.');
    process.exit(1);
  }
}

let resolvedJwtSecret = rawEnv.JWT_SECRET;
if (resolvedJwtSecret.length < 16) {
  resolvedJwtSecret = crypto.randomBytes(32).toString('hex');
  if (rawEnv.NODE_ENV === 'development') {
    console.warn(
      '[Config] JWT_SECRET not set in .env; using ephemeral session secret for this process.'
    );
  }
}

let resolvedEncryptionKey = rawEnv.ENCRYPTION_KEY;
if (resolvedEncryptionKey.length < 32) {
  resolvedEncryptionKey = crypto.randomBytes(32).toString('hex');
  if (rawEnv.NODE_ENV === 'development') {
    console.warn(
      '[Config] ENCRYPTION_KEY not set in .env; using ephemeral encryption key for this process.'
    );
  }
}

export const env = {
  ...rawEnv,
  GEMINI_MODEL: rawEnv.GEMINI_MODEL || 'gemini-3.8-flash',
  JWT_SECRET: resolvedJwtSecret,
  ENCRYPTION_KEY: resolvedEncryptionKey,
  COOKIE_NAME: 'buildflow_session',
  PGLITE_DATA_DIR_RESOLVED: path.isAbsolute(rawEnv.PGLITE_DATA_DIR)
    ? rawEnv.PGLITE_DATA_DIR
    : path.resolve(backendRoot, rawEnv.PGLITE_DATA_DIR),
} as const;
