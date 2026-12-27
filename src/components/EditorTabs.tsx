import type { Identity } from '../identity.ts';
import type { Brief, Editor, Reel } from '../types.ts';
import { useApi } from '../useApi.ts';
import { Message } from './Message.tsx';

interface Props {
  identity: Identity;
}

// Shows prices the Indian way, for example ₹1,50,000.
const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

export function MyProfile({ identity }: Props) {
  const profile = useApi<Editor>(`/api/editors/${encodeURIComponent(identity.id)}`, identity);
  if (profile.status === 'loading') return <Message title="Loading your profile…" />;
  if (profile.status === 'error') return <Message title="Your profile did not load" text={profile.message} />;

  const editor = profile.data;
  const rows = [
    ['Name', editor.name],
    ['City', editor.city],
    ['Languages', editor.languages.join(', ')],
    ['Software', editor.software.join(', ')],
    ['Starting rate', rupees.format(editor.startingRate)],
    ['Turnaround', `${editor.turnaroundDays} ${editor.turnaroundDays === 1 ? 'day' : 'days'}`],
    ['Available', editor.available ? 'Yes' : 'No'],
  ];

  return (
    <dl className="divide-y divide-cream/15">
      {rows.map(([label, value]) => (
        <div key={label} className="grid grid-cols-[8rem_1fr] gap-4 py-3">
          <dt className="text-cream/80">{label}</dt>
          <dd className="font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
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
        <li key={reel.id} className="py-4 font-semibold">
          {reel.title}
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
    <ul className="divide-y divide-cream/15">
      {requests.data.map((brief) => (
        <li key={brief.id} className="py-4">
          <p>{brief.content}</p>
          <p className="mt-1 font-semibold">{rupees.format(brief.offerPrice)}</p>
        </li>
      ))}
    </ul>
  );
}
