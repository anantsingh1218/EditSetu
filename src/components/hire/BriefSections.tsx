import { SECTIONS } from '../../brief.ts';
import type { Brief, BriefContent } from '../../types.ts';
import { quiet } from '../parts.tsx';

const STATUS = {
  sent: ['Waiting for an answer', 'border border-indigo-night/50'],
  accepted: ['Accepted', 'bg-marigold'],
  declined: ['Declined', 'bg-indigo-soft'],
  cancelled: ['Cancelled', 'bg-indigo-soft'],
} as const;

export function StatusLabel({ status }: { status: Brief['status'] }) {
  const [text, look] = STATUS[status];
  return <span className={`inline-block rounded-full px-3 py-0.5 font-semibold whitespace-nowrap ${look}`}>{text}</span>;
}

// Shows a brief for reading. Sections without text are left out.
export function BriefSections({ content, headings }: { content: BriefContent; headings?: BriefContent }) {
  return (
    <div className="grid gap-4">
      {SECTIONS.filter(([key]) => content[key] !== '').map(([key, title]) => (
        <section key={key}>
          <h3 className={`font-semibold ${quiet}`}>{headings?.[key] ?? title}</h3>
          <p className="whitespace-pre-line">{content[key]}</p>
        </section>
      ))}
    </div>
  );
}
