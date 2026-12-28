import { useEffect, useRef, useState } from 'react';
import type { FeedReel } from '../types.ts';
import { useReducedMotion } from '../useReducedMotion.ts';
import { SampleLabel } from './EditorDetails.tsx';
import { Message } from './Message.tsx';

interface Props {
  reel: FeedReel;
  isActive: boolean; // the reel on screen
  isNext: boolean; // the one after it, loaded early
  onOpenProfile: () => void;
  onHire: () => void;
}

export function ReelCard({ reel, isActive, isNext, onOpenProfile, onHire }: Props) {
  const reducedMotion = useReducedMotion();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [wantsPlay, setWantsPlay] = useState(!reducedMotion);
  const [failed, setFailed] = useState(false);
  const { editor, analysis } = reel;

  // Each time a reel leaves or enters the screen, forget an earlier tap.
  // With reduced motion, a reel starts only when it is tapped.
  useEffect(() => setWantsPlay(!reducedMotion), [isActive, reducedMotion]);

  const shouldPlay = isActive && wantsPlay && !failed;

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !shouldPlay) return;

    function play() {
      if (!video || document.hidden) return;
      video.muted = true; // iPhone Safari starts a video by itself only when it is muted
      video.play().catch((error: DOMException) => {
        // The browser refused, for example in Low Power Mode. Show the play button.
        if (error.name === 'NotAllowedError') setWantsPlay(false);
      });
    }

    play();
    // Phones pause videos in the background, so start again on return.
    document.addEventListener('visibilitychange', play);
    return () => {
      document.removeEventListener('visibilitychange', play);
      video.pause();
    };
  }, [shouldPlay]);

  const labels = analysis
    ? [
        analysis.niche,
        analysis.pacing === 'unclear' ? 'pace unclear' : `${analysis.pacing} pace`,
        ...analysis.styles.slice(0, 3),
      ]
    : ['Not analysed yet'];

  return (
    <article
      aria-label={`${reel.title}, by ${editor.name}`}
      className="relative h-full snap-start snap-always overflow-hidden bg-indigo-raised"
    >
      {failed ? (
        <div className="flex h-3/5 flex-col items-center justify-center gap-4 p-6 text-center">
          <Message title="This reel did not load" text="Check your connection, or scroll to the next one." />
          <button
            type="button"
            onClick={() => setFailed(false)}
            className="min-h-12 rounded-full bg-cream px-6 font-semibold text-indigo-night"
          >
            Try again
          </button>
        </div>
      ) : (
        <>
          {/* object-bottom keeps captions, which sit low in a reel, inside the crop. */}
          <video
            ref={videoRef}
            src={reel.videoUrl}
            muted
            loop
            playsInline
            preload={isActive || isNext ? 'auto' : 'none'}
            onError={() => setFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-bottom"
          />
          {/* The whole reel is one large play and pause button. */}
          <button
            type="button"
            aria-label={wantsPlay ? 'Pause reel' : 'Play reel'}
            onClick={() => setWantsPlay(!wantsPlay)}
            className="absolute inset-0 grid place-items-center focus-visible:-outline-offset-4"
          >
            {!wantsPlay && (
              <span className="grid size-20 place-items-center rounded-full bg-indigo-night/80">
                <svg viewBox="0 0 24 24" aria-hidden="true" className="ml-1 size-10 fill-cream">
                  <path d="M6 4l14 8-14 8z" />
                </svg>
              </span>
            )}
          </button>
        </>
      )}

      {/* Why this reel is here. It sits at the top, away from the reel's own captions. */}
      {reel.match?.reason && (
        <div className="pointer-events-none absolute inset-x-0 top-0 bg-linear-to-b from-indigo-night/95 from-50% to-transparent px-4 pt-4 pb-10">
          {reel.match.label && (
            <p className="mb-2 inline-block rounded-full bg-marigold px-3 font-semibold text-indigo-night">
              {reel.match.label}
            </p>
          )}
          <p className="leading-snug">{reel.match.reason}</p>
        </div>
      )}

      {/* Taps on plain text pass through to the play button. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-indigo-night from-45% via-indigo-night/80 via-75% to-transparent px-4 pt-10 pb-4">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            data-open-profile
            onClick={onOpenProfile}
            className="pointer-events-auto min-h-12 min-w-0 truncate text-left font-display text-2xl font-bold underline decoration-marigold decoration-2 underline-offset-4"
          >
            {editor.name}
          </button>
          {editor.isSample && <SampleLabel />}
        </div>
        <p className="leading-snug">
          {editor.city} · {editor.languages.join(', ')}
        </p>
        <ul aria-label="About this reel" className="mt-2 flex flex-wrap gap-1">
          {labels.map((label, index) => (
            <li key={index} className="rounded-full border border-cream/40 bg-indigo-night px-2.5 text-base first-letter:uppercase">
              {label}
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={onHire}
          disabled={!editor.available}
          className="pointer-events-auto mt-3 min-h-12 w-full rounded-full bg-marigold px-6 font-semibold text-indigo-night disabled:cursor-not-allowed disabled:bg-cream/80"
        >
          {editor.available ? 'Hire this editor' : 'Not taking new work right now'}
        </button>
      </div>
    </article>
  );
}
