import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const MAX_REEL_BYTES = 25 * 1024 * 1024; // 25 MB
export const UPLOAD_DIR = path.join(import.meta.dirname, '../data/uploads/reels');
export const DELIVERY_DIR = path.join(import.meta.dirname, '../data/uploads/deliveries');
export const CHAT_UPLOAD_DIR = path.join(import.meta.dirname, '../data/uploads/chat');

const ALLOWED_CHAT_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
  'audio/mpeg': '.mp3',
  'audio/wav': '.wav',
  'audio/webm': '.webm',
  'audio/mp4': '.m4a',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
};

export function resolveChatExtension(mimeType: string): string | null {
  const clean = mimeType.split(';')[0]?.trim().toLowerCase() ?? '';
  return ALLOWED_CHAT_EXTENSIONS[clean] ?? null;
}

export async function saveChatAttachment(
  attachmentId: string,
  mimeType: string,
  bytes: Uint8Array,
  dir = CHAT_UPLOAD_DIR,
): Promise<{ filePath: string; url: string }> {
  const ext = resolveChatExtension(mimeType);
  if (!ext) throw new Error('Unsupported file type. Send an image, video, audio clip, PDF, or text file.');
  await mkdir(dir, { recursive: true });
  const fileName = `${attachmentId}${ext}`;
  const filePath = path.join(dir, fileName);
  await writeFile(filePath, bytes);
  return { filePath, url: `/uploads/chat/${fileName}` };
}

// Checks the MP4 container signature ("ftyp" at bytes 4..7) so non-MP4 files are refused.
export function isMp4(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  return bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70;
}

export function checkReelTitle(value: unknown): string {
  if (typeof value !== 'string') throw new Error('Enter a title for your reel.');
  const trimmed = value.trim();
  if (trimmed === '' || trimmed.length > 100) {
    throw new Error('Title must be between 1 and 100 characters.');
  }
  return trimmed;
}

export async function saveUploadedReel(
  reelId: string,
  bytes: Uint8Array,
  dir = UPLOAD_DIR,
): Promise<{ filePath: string; videoUrl: string }> {
  await mkdir(dir, { recursive: true });
  const filePath = path.join(dir, `${reelId}.mp4`);
  await writeFile(filePath, bytes);
  return { filePath, videoUrl: `/uploads/reels/${reelId}.mp4` };
}

export async function saveDeliveryVideo(
  deliveryId: string,
  bytes: Uint8Array,
  dir = DELIVERY_DIR,
): Promise<{ filePath: string; videoUrl: string }> {
  await mkdir(dir, { recursive: true });
  const filePath = path.join(dir, `${deliveryId}.mp4`);
  await writeFile(filePath, bytes);
  return { filePath, videoUrl: `/uploads/deliveries/${deliveryId}.mp4` };
}
