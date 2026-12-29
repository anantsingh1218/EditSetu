import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const PREFIX = 'enc:v1:';

function deriveKey(secret: string): Buffer {
  return createHash('sha256').update(`editsetu-msg-at-rest:${secret}`).digest();
}

// Encrypts chat text at rest using AES-256-GCM when AUTH_SECRET is configured.
// Falls back to plaintext transparently in local demo mode (no AUTH_SECRET).
export function encryptAtRest(plain: string, secret = process.env.AUTH_SECRET): string {
  if (!secret || secret.trim() === '' || plain === '') return plain;
  const key = deriveKey(secret);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

// Decrypts an at-rest encrypted string; returns legacy plaintext unchanged.
export function decryptAtRest(stored: string, secret = process.env.AUTH_SECRET): string {
  if (!stored.startsWith(PREFIX)) return stored;
  if (!secret || secret.trim() === '') return stored;
  const parts = stored.slice(PREFIX.length).split(':');
  if (parts.length !== 3) return stored;
  try {
    const key = deriveKey(secret);
    const iv = Buffer.from(parts[0], 'base64url');
    const tag = Buffer.from(parts[1], 'base64url');
    const ciphertext = Buffer.from(parts[2], 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch {
    return stored;
  }
}
