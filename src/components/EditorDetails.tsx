import type { Editor } from '../types.ts';

// Shows prices the Indian way, for example ₹1,50,000.
export const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

// A list of labels and values, used by profiles and the reel analysis.
export function Details({ rows }: { rows: [label: string, value: string][] }) {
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

export function SampleLabel() {
  return (
    <span className="inline-block rounded-full bg-cream px-3 py-0.5 text-base font-semibold whitespace-nowrap text-indigo-night">
      Sample profile
    </span>
  );
}

// The full profile, seen by creators and by the editor.
export function EditorDetails({ editor }: { editor: Editor }) {
  return (
    <>
      {editor.isSample && (
        <p className="mb-3">
          <SampleLabel />
        </p>
      )}
      <Details
        rows={[
          ['Name', editor.name],
          ['City', editor.city],
          ['Languages', editor.languages.join(', ')],
          ['Software', editor.software.join(', ')],
          ['Starting rate', rupees.format(editor.startingRate)],
          ['Turnaround', `${editor.turnaroundDays} ${editor.turnaroundDays === 1 ? 'day' : 'days'}`],
          ['Available', editor.available ? 'Yes' : 'No'],
        ]}
      />
    </>
  );
}
