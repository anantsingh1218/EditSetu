import { MAX_SECONDS, MIN_SECONDS, SAMPLE_RATE, encodeWav, isSilent } from './wav.ts';

export interface Speech {
  wav: Blob;
  url: string; // for playback on this page
  seconds: number;
}

// Large enough for a minute of any common audio format.
const MAX_FILE_BYTES = 25 * 1024 * 1024;

// Converts a recording or an audio file to mono WAV. Chrome records WebM and
// iPhone records MP4, so this gives the server one format from every browser.
export async function toSpeech(file: Blob, source: 'recording' | 'upload'): Promise<Speech> {
  if (file.size > MAX_FILE_BYTES) throw new Error('This file is too large. The limit is 25 MB.');

  let audio: AudioBuffer;
  try {
    // The browser also changes the sample rate for us while decoding.
    const context = new OfflineAudioContext(1, 1, SAMPLE_RATE);
    audio = await context.decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error('We could not read this audio. Try an MP3, M4A or WAV file.');
  }

  if (audio.duration < MIN_SECONDS) throw new Error('This is too short. Please say a little more.');
  // A recording can run a moment past the limit, and that is cut off below.
  if (source === 'upload' && audio.duration > MAX_SECONDS + 0.5) {
    throw new Error(`This file is longer than ${MAX_SECONDS} seconds. Please choose a shorter one.`);
  }

  // Mix all channels into one.
  const samples = new Float32Array(Math.min(audio.length, MAX_SECONDS * SAMPLE_RATE));
  for (let channel = 0; channel < audio.numberOfChannels; channel += 1) {
    const data = audio.getChannelData(channel);
    for (let i = 0; i < samples.length; i += 1) samples[i] += data[i] / audio.numberOfChannels;
  }
  if (isSilent(samples)) {
    throw new Error('We could not hear anything. Check your microphone, move closer and try again.');
  }

  const wav = new Blob([encodeWav(samples)], { type: 'audio/wav' });
  return { wav, url: URL.createObjectURL(wav), seconds: samples.length / SAMPLE_RATE };
}
