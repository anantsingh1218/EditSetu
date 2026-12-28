import { useState } from 'react';
import { toSpeech, type Speech } from '../../speech.ts';
import { useRecorder } from '../../useRecorder.ts';
import { MAX_SECONDS } from '../../wav.ts';
import { Problem, StepTitle, fieldBox, mainButton, plainButton } from './parts.tsx';

interface Props {
  speech: Speech | null;
  text: string;
  problem: string | null; // why the last try failed
  onSpeech: (speech: Speech) => void;
  onText: (text: string) => void;
  onProblem: (problem: string | null) => void;
  onSend: (source: 'speech' | 'text') => void;
  onFillByHand: () => void;
}

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

export function DescribeStep({ speech, text, problem, onSpeech, onText, onProblem, onSend, onFillByHand }: Props) {
  const [isTyping, setIsTyping] = useState(text !== '' && !speech);
  const [isPreparing, setIsPreparing] = useState(false);
  const recorder = useRecorder((recording) => void prepare(recording, 'recording'), onProblem);

  async function prepare(file: Blob, source: 'recording' | 'upload') {
    setIsPreparing(true);
    onProblem(null);
    try {
      onSpeech(await toSpeech(file, source));
    } catch (error) {
      onProblem((error as Error).message);
    } finally {
      setIsPreparing(false);
    }
  }

  function record() {
    onProblem(null);
    void recorder.start();
  }

  const isRecording = recorder.status === 'recording';
  const isBusy = isPreparing || recorder.status !== 'idle';

  return (
    <>
      <StepTitle>What do you need edited?</StepTitle>
      <p className="mt-2 text-cream/80">
        Say it in Hindi, Telugu, English or a mix. Mention the topic, style, length, platform and deadline.
      </p>

      {problem && (
        <Problem>
          <p>{problem}</p>
          {speech && !isTyping && <p className="mt-1">Your recording is still here.</p>}
          <button type="button" onClick={onFillByHand} className={`${plainButton} mt-3`}>
            Fill in the details by hand
          </button>
        </Problem>
      )}

      {isTyping ? (
        <form
          className="mt-6"
          onSubmit={(event) => {
            event.preventDefault();
            onSend('text');
          }}
        >
          <label htmlFor="job-text" className="font-semibold">
            Your job
          </label>
          <textarea
            id="job-text"
            required
            rows={6}
            maxLength={3000}
            value={text}
            onChange={(event) => onText(event.target.value)}
            className={`${fieldBox} py-3`}
          />
          <div className="mt-5 grid gap-3 sm:flex">
            <button type="submit" disabled={text.trim() === ''} className={mainButton}>
              Continue
            </button>
            <button type="button" onClick={() => setIsTyping(false)} className={plainButton}>
              Use my voice instead
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-6">
          <div className="rounded-3xl bg-indigo-raised p-6 text-center">
            {isRecording ? (
              <>
                <p role="timer" className="font-display text-5xl font-bold tabular-nums">
                  {clock(recorder.seconds)}
                </p>
                <p className="mt-1 text-cream/80">Recording. It stops at {clock(MAX_SECONDS)}.</p>
                <button type="button" onClick={recorder.stop} className={`${mainButton} mt-5 w-full sm:w-60`}>
                  Stop
                </button>
              </>
            ) : isPreparing ? (
              <p role="status">Preparing your recording…</p>
            ) : speech ? (
              <>
                <p className="font-semibold">Your recording, {clock(Math.max(1, speech.seconds))}</p>
                <audio src={speech.url} controls aria-label="Your recording" className="mt-3 w-full" />
                <div className="mt-5 grid gap-3 sm:flex sm:justify-center">
                  <button type="button" disabled={isBusy} onClick={() => onSend('speech')} className={mainButton}>
                    Use this recording
                  </button>
                  <button type="button" disabled={isBusy} onClick={record} className={plainButton}>
                    Re-record
                  </button>
                </div>
              </>
            ) : (
              <>
                <button type="button" disabled={isBusy} onClick={record} className={`${mainButton} w-full sm:w-60`}>
                  {recorder.status === 'asking' ? 'Waiting for the microphone…' : 'Record'}
                </button>
                <p className="mt-3 text-cream/80">Up to {MAX_SECONDS} seconds</p>
              </>
            )}
          </div>

          {!isBusy && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label
                className={`${plainButton} grid cursor-pointer place-items-center has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-marigold`}
              >
                Upload an audio file
                <input
                  type="file"
                  accept="audio/*,.m4a,.mp3,.wav"
                  className="sr-only"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = ''; // so the same file can be chosen again
                    if (file) void prepare(file, 'upload');
                  }}
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  onProblem(null);
                  setIsTyping(true);
                }}
                className={plainButton}
              >
                Type instead
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
