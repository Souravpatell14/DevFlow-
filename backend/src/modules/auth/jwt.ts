import crypto from 'node:crypto';
import { env } from '../../config/env.js';

export interface AuthTokenPayload {
  sub: string;
  ver: number;
  iat: number;
  exp: number;
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

export function signAuthToken(userId: string, tokenVersion: number): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: userId,
      ver: tokenVersion,
      iat: now,
      exp: now + env.JWT_EXPIRES_IN_SECONDS,
    } satisfies AuthTokenPayload)
  );

  const signingInput = `${header}.${payload}`;
  const signature = crypto
    .createHmac('sha256', env.JWT_SECRET)
    .update(signingInput)
    .digest('base64url');

  return `${signingInput}.${signature}`;
}

export function verifyAuthToken(token: string): AuthTokenPayload | null {
  const segments = token.split('.');
  if (segments.length !== 3) {
    return null;
  }

  const [header, payload, signature] = segments;
  if (!header || !payload || !signature) {
    return null;
  }

  const signingInput = `${header}.${payload}`;
  const expectedSig = crypto
    .createHmac('sha256', env.JWT_SECRET)
    .update(signingInput)
    .digest();

  let actualSig: Buffer;
  try {
    actualSig = Buffer.from(signature, 'base64url');
  } catch {
    return null;
  }

  if (
    actualSig.length !== expectedSig.length ||
    !crypto.timingSafeEqual(actualSig, expectedSig)
  ) {
    return null;
  }

  try {
    const parsedHeader = JSON.parse(base64UrlDecode(header)) as { alg?: string; typ?: string };
    if (parsedHeader.alg !== 'HS256') {
      return null;
    }

    const decoded = JSON.parse(base64UrlDecode(payload)) as Partial<AuthTokenPayload>;
    if (
      typeof decoded.sub !== 'string' ||
      typeof decoded.ver !== 'number' ||
      typeof decoded.exp !== 'number' ||
      typeof decoded.iat !== 'number'
    ) {
      return null;
    }

    const now = Math.floor(Date.now() / 1000);
    if (decoded.exp <= now) {
      return null;
    }

    return decoded as AuthTokenPayload;
  } catch {
    return null;
  }
}
