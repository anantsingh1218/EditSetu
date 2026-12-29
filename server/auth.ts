import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';
import type { Role } from '../src/types.ts';
import type { Identity } from './roles.ts';

export const SESSION_COOKIE = 'editsetu_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface AuthUser {
  id: string;
  email: string;
  role: Role;
  name: string;
  passwordHash: string; // format: "<saltHex>:<derivedKeyHex>"
}

export interface SessionIdentity extends Identity {
  name?: string;
  email?: string;
}

interface SessionPayload {
  sub: string;
  role: Role;
  name?: string;
  email?: string;
  exp: number; // unix timestamp in seconds
}

// Derives a 32-byte AES-256 key from AUTH_SECRET.
function deriveKey(secret: string): Buffer {
  return createHash('sha256').update(secret, 'utf8').digest();
}

// Hashes a password with a random 16-byte salt using Node's built-in scrypt.
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = scryptSync(password, salt, expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// Encrypts and authenticates the session payload with AES-256-GCM,
// so raw user IDs and roles are never readable in the cookie.
export function signSession(
  identity: SessionIdentity,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): string {
  const payload: SessionPayload = {
    sub: identity.id,
    role: identity.role,
    ...(identity.name ? { name: identity.name } : {}),
    ...(identity.email ? { email: identity.email } : {}),
    exp: nowSeconds + SESSION_MAX_AGE_SECONDS,
  };
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', deriveKey(secret), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${encrypted.toString('base64url')}.${tag.toString('base64url')}`;
}

export function verifySession(
  token: string | undefined,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): SessionIdentity | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [ivPart, dataPart, tagPart] = parts;

  try {
    const iv = Buffer.from(ivPart, 'base64url');
    const encrypted = Buffer.from(dataPart, 'base64url');
    const tag = Buffer.from(tagPart, 'base64url');
    if (iv.length !== 12 || tag.length !== 16) return null;

    const decipher = createDecipheriv('aes-256-gcm', deriveKey(secret), iv);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
    const parsed = JSON.parse(plain) as Partial<SessionPayload>;
    if ((parsed.role !== 'creator' && parsed.role !== 'editor') || typeof parsed.sub !== 'string' || !parsed.sub) {
      return null;
    }
    if (typeof parsed.exp !== 'number' || parsed.exp <= nowSeconds) return null;
    return {
      role: parsed.role,
      id: parsed.sub,
      ...(typeof parsed.name === 'string' && parsed.name ? { name: parsed.name } : {}),
      ...(typeof parsed.email === 'string' && parsed.email ? { email: parsed.email } : {}),
    };
  } catch {
    return null;
  }
}

// Parses one named cookie from the raw Cookie header without needing cookie-parser.
export function readCookie(req: Request, name: string): string | undefined {
  const header = req.get('cookie');
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const [rawKey, ...rest] = part.trim().split('=');
    if (rawKey === name) return decodeURIComponent(rest.join('='));
  }
  return undefined;
}

export function setSessionCookie(res: Response, token: string): void {
  const isProd = process.env.NODE_ENV === 'production';
  const flags = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
    ...(isProd ? ['Secure'] : []),
  ];
  res.set('Set-Cookie', flags.join('; '));
}

export function clearSessionCookie(res: Response): void {
  const isProd = process.env.NODE_ENV === 'production';
  const flags = [
    `${SESSION_COOKIE}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
    ...(isProd ? ['Secure'] : []),
  ];
  res.set('Set-Cookie', flags.join('; '));
}
