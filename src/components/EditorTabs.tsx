import type { Identity } from '../identity.ts';
import type { Brief, Editor, Reel, ReelAnalysis } from '../types.ts';
import { useApi } from '../useApi.ts';
import { Details, EditorDetails } from './EditorDetails.tsx';
import { EditorRequest } from './hire/EditorRequest.tsx';
import { Message } from './Message.tsx';

interface Props {
  identity: Identity;
}

export function MyProfile({ identity }: Props) {
  const profile = useApi<Editor>(`/api/editors/${encodeURIComponent(identity.id)}`, identity);
  if (profile.status === 'loading') return <Message title="Loading your profile…" />;
  if (profile.status === 'error') return <Message title="Your profile did not load" text={profile.message} />;

  return <EditorDetails editor={profile.data} />;
}

function ReelDetails({ analysis }: { analysis: ReelAnalysis | null }) {
  if (!analysis) return <p className="py-3 text-cream/80">Not analysed yet</p>;
  return (
    <Details
      rows={[
        ['Niche', analysis.niche],
        ['Styles', analysis.styles.join(', ')],
        ['Pacing', analysis.pacing],
        ['Captions', analysis.captionStyle],
        ['Mood', analysis.mood],
        ['Summary', analysis.summary],
      ]}
    />
  );
}

export function MyReels({ identity }: Props) {
  const reels = useApi<Reel[]>('/api/my/reels', identity);
  if (reels.status === 'loading') return <Message title="Loading your reels…" />;
  if (reels.status === 'error') return <Message title="Your reels did not load" text={reels.message} />;
  if (reels.data.length === 0) {
    return <Message title="No reels yet" text="Your reels will appear here. Only creators and you can see them." />;
  }
  return (
    <ul className="divide-y divide-cream/15">
      {reels.data.map((reel) => (
        <li key={reel.id} className="grid gap-5 py-6 sm:grid-cols-[15rem_1fr] sm:gap-8">
          <video
            src={reel.videoUrl}
            aria-label={reel.title}
            controls
            playsInline
            preload="metadata"
            className="mx-auto aspect-[9/16] w-full max-w-60 rounded-2xl bg-indigo-raised"
          />
          <div>
            <h2 className="mb-2 text-2xl">{reel.title}</h2>
            <ReelDetails analysis={reel.analysis} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Requests({ identity }: Props) {
  const requests = useApi<Brief[]>('/api/my/requests', identity);
  if (requests.status === 'loading') return <Message title="Loading your requests…" />;
  if (requests.status === 'error') return <Message title="Your requests did not load" text={requests.message} />;
  if (requests.data.length === 0) {
    return <Message title="No requests yet" text="When a creator wants to hire you, their request will appear here." />;
  }
  return (
    <ul className="grid gap-5">
      {[...requests.data].reverse().map((brief) => (
        <EditorRequest key={brief.id} identity={identity} request={brief} />
      ))}
    </ul>
  );
}
