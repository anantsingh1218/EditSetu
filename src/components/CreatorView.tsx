import { useCallback, useEffect, useRef, useState } from 'react';
import { formatDate } from '../dates.ts';
import type { Brief, FeedReel, Job } from '../types.ts';
import { readSaved, save } from '../identity.ts';
import { useApi } from '../useApi.ts';
import { EditorProfile } from './EditorProfile.tsx';
import { HireFlow } from './hire/HireFlow.tsx';
import { MyRequests } from './hire/MyRequests.tsx';
import { JobFlow } from './job/JobFlow.tsx';
import { Message } from './Message.tsx';
import { ReelFeed } from './ReelFeed.tsx';

// The open screen is kept in the browser history, so the phone's
// back button or swipe returns to the feed.
interface OpenScreen {
  editorId?: string; // an editor's profile
  job?: boolean; // describe a job
  hireAfter?: string; // the editor to hire once the job is saved
  hire?: string; // the brief for this editor
  requests?: boolean; // my requests
}
const screenInHistory = () => (history.state ?? {}) as OpenScreen;

// One line about the job, for example "Food · 30 seconds · by Fri, 1 Jan".
function summarise(job: Job): string {
  const parts = [job.niche, job.length, job.platform, job.deadline && `by ${formatDate(job.deadline)}`];
  return parts.filter(Boolean).join(' · ') || job.transcript;
}

export function CreatorView({ creatorId }: { creatorId: string }) {
  const identity = { role: 'creator', id: creatorId } as const;
  const savedJobs = useApi<Job[]>('/api/my/jobs', identity);
  const [newJob, setNewJob] = useState<Job | null>(null);
  const [clearedId, setClearedId] = useState(() => readSaved('clearedJobId'));

  // The newest job orders the feed, unless the creator cleared it.
  const newest = newJob ?? (savedJobs.status === 'ready' ? savedJobs.data.at(-1) : undefined);
  const job = newest?.id === clearedId ? undefined : newest;
  const isJobKnown = newJob !== null || savedJobs.status !== 'loading';
  const feed = useApi<FeedReel[]>(!isJobKnown ? null : job ? `/api/feed?job=${job.id}` : '/api/feed', identity);

  const [requestsKey, setRequestsKey] = useState(0);
  const requests = useApi<Brief[]>('/api/my/requests', identity, requestsKey);
  const [activeIndex, setActiveIndex] = useState(0);
  // After hiring with a new job the feed has a new order, so find this editor's reel in it.
  const [returnToEditor, setReturnToEditor] = useState<string | null>(null);
  const [screen, setScreen] = useState(screenInHistory);
  const returning = useRef(false);

  useEffect(() => {
    const onPopState = () => setScreen(screenInHistory());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  function open(next: OpenScreen) {
    history.pushState(next, '');
    returning.current = next.editorId !== undefined || next.hire !== undefined;
    setScreen(next);
  }

  // Swaps the open screen, so that "back" still goes straight to the feed.
  function replace(next: OpenScreen) {
    history.replaceState(next, '');
    setScreen(next);
  }

  const handleActiveChange = useCallback((index: number) => {
    setActiveIndex(index);
    setReturnToEditor(null);
  }, []);

  // Clearing changes only the order of the feed. The job itself stays saved.
  function clearJob(id: string) {
    save('clearedJobId', id);
    setClearedId(id);
    setActiveIndex(0);
  }

  if (screen.job) {
    return (
      <main className="min-h-0 flex-1 overflow-y-auto">
        <JobFlow
          identity={identity}
          onSaved={(saved) => {
            setNewJob(saved);
            setActiveIndex(0); // start at the best reel
            if (screen.hireAfter) {
              setReturnToEditor(screen.hireAfter);
              returning.current = true;
              replace({ hire: screen.hireAfter });
            } else {
              history.back();
            }
          }}
          onBack={() => history.back()}
        />
      </main>
    );
  }

  const reels = feed.status === 'ready' ? feed.data : [];
  const sentRequests = requests.status === 'ready' ? requests.data : [];
  const profileReels = reels.filter((reel) => reel.editorId === screen.editorId);

  if (profileReels.length > 0) {
    return (
      <main className="min-h-0 flex-1 overflow-y-auto">
        <EditorProfile editor={profileReels[0].editor} reels={profileReels} onBack={() => history.back()} />
      </main>
    );
  }

  if (screen.requests) {
    return (
      <main className="min-h-0 flex-1 overflow-y-auto">
        <MyRequests
          requests={requests}
          onRefresh={() => setRequestsKey(requestsKey + 1)}
          onBack={() => history.back()}
        />
      </main>
    );
  }

  // On the first load, wait to know what was already sent. Later refreshes must not close the brief.
  const isFirstLoad = requestsKey === 0 && requests.status === 'loading';
  const hireReel = isFirstLoad ? undefined : reels.find((reel) => reel.editorId === screen.hire);
  if (hireReel && job) {
    return (
      <main className="min-h-0 flex-1 overflow-y-auto">
        <HireFlow
          key={`${job.id} ${hireReel.editorId}`}
          identity={identity}
          job={job}
          editor={hireReel.editor}
          alreadySent={sentRequests.some((item) => item.jobId === job.id && item.editorId === hireReel.editorId)}
          onSent={() => setRequestsKey(requestsKey + 1)}
          onSeeRequests={() => replace({ requests: true })}
          onBack={() => history.back()}
        />
      </main>
    );
  }

  const returnIndex = reels.findIndex((reel) => reel.editorId === returnToEditor);
  const latest = sentRequests.at(-1);

  return (
    <main className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col lg:grid lg:grid-cols-[1fr_24.5rem_1fr] lg:gap-10 lg:px-8 lg:py-5">
      <div className="px-4 py-2 sm:px-8 lg:px-0 lg:pt-10">
        <section className="flex items-center justify-between gap-4 lg:flex-col lg:items-start lg:justify-start">
          {job ? (
            <div role="status" className="min-w-0">
              <h1 className="text-lg leading-tight lg:text-4xl">Your job</h1>
              {reels[0]?.match?.isBasic && <p className="text-sm text-cream/80 lg:mt-2 lg:text-base">Basic matching</p>}
              <p className="line-clamp-2 text-base leading-snug first-letter:uppercase lg:mt-3 lg:line-clamp-4 lg:text-lg">
                {summarise(job)}
              </p>
            </div>
          ) : (
            <div>
              <h1 className="text-lg leading-tight lg:text-4xl">Find your editor by their real work</h1>
              <p className="mt-3 hidden text-cream/80 lg:block">
                Scroll reels made by video editors across India, and hire the one whose style fits yours.
              </p>
            </div>
          )}
          <div className="flex shrink-0 gap-3">
            {job && (
              <button
                type="button"
                onClick={() => clearJob(job.id)}
                className="min-h-12 rounded-full border-2 border-cream/50 px-5 font-semibold"
              >
                Clear job
              </button>
            )}
            {/* A phone has room for one button. There, clear the job first to describe a new one. */}
            <button
              type="button"
              onClick={() => open({ job: true })}
              className={`min-h-12 rounded-full bg-marigold px-5 font-semibold text-indigo-night ${job ? 'hidden lg:block' : ''}`}
            >
              {job ? 'New job' : 'Describe your job'}
            </button>
          </div>
        </section>
        {/* Appears only after the first request is sent. */}
        {latest && (
          <button
            type="button"
            onClick={() => {
              setRequestsKey(requestsKey + 1); // the editor may have answered
              open({ requests: true });
            }}
            className="flex min-h-12 w-full items-center gap-2 text-left lg:mt-6"
          >
            <span className="font-semibold whitespace-nowrap underline underline-offset-4">My requests</span>
            <span className="truncate text-cream/80">
              {latest.editorName}: {latest.status === 'sent' ? 'waiting' : latest.status}
            </span>
          </button>
        )}
      </div>

      <section
        aria-label="Reel feed"
        className="min-h-0 w-full flex-1 self-center overflow-hidden bg-indigo-raised sm:max-w-[24.5rem] sm:rounded-3xl lg:h-full lg:self-auto"
      >
        {reels.length > 0 ? (
          <ReelFeed
            reels={reels}
            activeIndex={returnIndex >= 0 ? returnIndex : activeIndex}
            onActiveChange={handleActiveChange}
            onOpenProfile={(editorId) => open({ editorId })}
            onHire={(editorId) => open(job ? { hire: editorId } : { job: true, hireAfter: editorId })}
            returning={returning.current}
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center p-6 text-center">
            {feed.status === 'loading' && <Message title="Loading reels…" />}
            {feed.status === 'error' && <Message title="Reels did not load" text={feed.message} />}
            {feed.status === 'ready' && (
              <Message title="No reels yet" text="Editors' reels will appear here once they are added." />
            )}
          </div>
        )}
      </section>
    </main>
  );
}
