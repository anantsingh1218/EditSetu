import { useEffect, useRef, useState } from 'react';
import { MAX_SECONDS } from './wav.ts';

function explainMicrophoneError(error: unknown): string {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError') {
    return 'The microphone is blocked. Allow it for this site in your browser settings, then try again.';
  }
  if (name === 'NotFoundError') return 'We could not find a microphone on this device.';
  return 'The microphone did not start. Another app may be using it.';
}

type Status = 'idle' | 'asking' | 'recording';

// Records from the microphone and stops by itself at the time limit.
export function useRecorder(onDone: (recording: Blob) => void, onError: (message: string) => void) {
  const [status, setStatus] = useState<Status>('idle');
  const [seconds, setSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const isGone = useRef(false);

  // Turn the microphone off when the creator leaves this screen.
  useEffect(() => {
    isGone.current = false;
    return () => {
      isGone.current = true;
      recorderRef.current?.stream.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    if (status !== 'recording') return;
    const startedAt = performance.now();
    const timer = setInterval(() => {
      const passed = (performance.now() - startedAt) / 1000;
      setSeconds(Math.min(passed, MAX_SECONDS));
      if (passed >= MAX_SECONDS) stop();
    }, 200);
    return () => clearInterval(timer);
  }, [status]);

  async function start() {
    // Browsers offer the microphone only on https pages and on localhost.
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onError('This page cannot use the microphone. Open the site with https, or upload a file instead.');
      return;
    }
    setStatus('asking');
    setSeconds(0);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (isGone.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const recorder = new MediaRecorder(stream);
      const parts: Blob[] = [];
      recorder.ondataavailable = (event) => parts.push(event.data);
      // Also runs when a phone call or a removed microphone ends the recording.
      recorder.onstop = () => {
        recorder.stream.getTracks().forEach((track) => track.stop());
        if (isGone.current) return;
        setStatus('idle');
        onDone(new Blob(parts, { type: recorder.mimeType }));
      };
      recorder.start();
      recorderRef.current = recorder;
      setStatus('recording');
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop());
      setStatus('idle');
      onError(explainMicrophoneError(error));
    }
  }

  function stop() {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  }

  return { status, seconds, start, stop };
}
