import type { Reel } from '../types.ts';
import { useApi } from '../useApi.ts';
import { Message } from './Message.tsx';

export function CreatorView({ creatorId }: { creatorId: string }) {
  const feed = useApi<Reel[]>('/api/feed', { role: 'creator', id: creatorId });

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_24rem] lg:gap-16">
      <section className="lg:pt-10">
        <h1 className="max-w-lg text-4xl leading-tight lg:text-6xl">Find your editor by their real work</h1>
        <p className="mt-3 max-w-md text-cream/80 lg:text-xl">
          Scroll reels made by video editors across India, and hire the one whose style fits yours.
        </p>
        {/* The job form is a later task, so the button is off for now. */}
        <button
          type="button"
          disabled
          aria-describedby="job-note"
          className="mt-6 min-h-14 w-full rounded-full bg-marigold px-8 text-xl font-semibold text-indigo-night disabled:cursor-not-allowed disabled:opacity-70 sm:w-auto"
        >
          Describe your job
        </button>
        <p id="job-note" className="mt-2 text-base text-cream/80">
          Job descriptions are not open yet.
        </p>
      </section>

      <section
        aria-label="Reel feed"
        className="flex min-h-96 flex-col items-center justify-center rounded-3xl bg-indigo-raised p-6 text-center lg:aspect-[9/16] lg:max-h-[75dvh] lg:w-full"
      >
        {feed.status === 'loading' && <Message title="Loading reels…" />}
        {feed.status === 'error' && <Message title="Reels did not load" text={feed.message} />}
        {feed.status === 'ready' &&
          (feed.data.length === 0 ? (
            <Message title="No reels yet" text="Editors' reels will appear here once they are added." />
          ) : (
            <ul className="space-y-3">
              {feed.data.map((reel) => (
                <li key={reel.id}>{reel.title}</li>
              ))}
            </ul>
          ))}
      </section>
    </div>
  );
}
