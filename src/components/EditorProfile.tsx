import { useEffect, useRef, type SyntheticEvent } from 'react';
import type { Editor, Reel } from '../types.ts';
import { EditorDetails } from './EditorDetails.tsx';

interface Props {
  editor: Editor;
  reels: Reel[];
  onBack: () => void;
}

// Keeps to one playing video at a time.
function pauseOthers(event: SyntheticEvent<HTMLVideoElement>) {
  for (const video of document.querySelectorAll('video')) {
    if (video !== event.currentTarget) video.pause();
  }
}

// An editor's profile, as a creator sees it.
export function EditorProfile({ editor, reels, onBack }: Props) {
  const titleRef = useRef<HTMLHeadingElement>(null);

  // Move keyboard and screen reader focus to the new screen.
  useEffect(() => titleRef.current?.focus(), []);

  return (
    <div className="mx-auto max-w-3xl px-4 pt-4 pb-12 sm:px-8">
      <button type="button" onClick={onBack} className="min-h-12 pr-4 font-semibold underline underline-offset-4">
        ← Back to reels
      </button>
      <h1 ref={titleRef} tabIndex={-1} className="mt-3 mb-4 text-4xl outline-none">
        {editor.name}
      </h1>
      <EditorDetails editor={editor} />

      <h2 className="mt-10 mb-4 text-3xl">Reels</h2>
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {reels.map((reel) => (
          <li key={reel.id}>
            <video
              src={reel.videoUrl}
              aria-label={reel.title}
              controls
              muted
              playsInline
              preload="metadata"
              onPlay={pauseOthers}
              className="aspect-[9/16] w-full rounded-2xl bg-indigo-raised"
            />
            <p className="mt-2 font-semibold">{reel.title}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
