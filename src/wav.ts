// Reads and writes one simple kind of WAV file: mono, 16-bit, 16,000 samples a second.
// The browser makes these files and the server checks them, so both use this code.

export const SAMPLE_RATE = 16_000;
export const MIN_SECONDS = 0.5;
export const MAX_SECONDS = 60;
const HEADER_BYTES = 44;
export const MAX_WAV_BYTES = HEADER_BYTES + MAX_SECONDS * SAMPLE_RATE * 2;

// Turns samples between -1 and 1 into a WAV file.
export function encodeWav(samples: Float32Array): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(HEADER_BYTES + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i += 1) view.setUint8(offset + i, value.charCodeAt(i));
  };

  text(0, 'RIFF');
  view.setUint32(4, bytes.length - 8, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true); // size of this part
  view.setUint16(20, 1, true); // plain, uncompressed audio
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true); // bytes a second
  view.setUint16(32, 2, true); // bytes a sample
  view.setUint16(34, 16, true); // bits a sample
  text(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  samples.forEach((sample, index) => {
    const limited = Math.max(-1, Math.min(1, sample));
    view.setInt16(HEADER_BYTES + index * 2, Math.round(limited * 32767), true);
  });
  return bytes;
}

// Checks a WAV file and returns its samples. Returns null for any other file.
export function readWav(bytes: Uint8Array): Float32Array | null {
  if (bytes.length < HEADER_BYTES || bytes.length % 2 !== 0) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const text = (offset: number) => String.fromCharCode(...bytes.subarray(offset, offset + 4));

  const isOurFormat =
    text(0) === 'RIFF' && text(8) === 'WAVE' && text(12) === 'fmt ' && text(36) === 'data' &&
    view.getUint32(16, true) === 16 &&
    view.getUint16(20, true) === 1 &&
    view.getUint16(22, true) === 1 &&
    view.getUint32(24, true) === SAMPLE_RATE &&
    view.getUint16(34, true) === 16 &&
    view.getUint32(40, true) === bytes.length - HEADER_BYTES; // the stated length must be true
  if (!isOurFormat) return null;

  const samples = new Float32Array((bytes.length - HEADER_BYTES) / 2);
  for (let i = 0; i < samples.length; i += 1) samples[i] = view.getInt16(HEADER_BYTES + i * 2, true) / 32767;
  return samples;
}

// Speech has at least a few loud moments. This checks each tenth of a second.
export function isSilent(samples: Float32Array): boolean {
  const size = SAMPLE_RATE / 10;
  let loudParts = 0;
  for (let start = 0; start + size <= samples.length; start += size) {
    let total = 0;
    for (let i = start; i < start + size; i += 1) total += samples[i] ** 2;
    if (Math.sqrt(total / size) > 0.006) loudParts += 1;
  }
  return loudParts < 3;
}
