import { useState, type FormEvent, type ReactNode } from 'react';
import { todayInIndia } from '../../dates.ts';
import type { JobDetails, Pacing } from '../../types.ts';
import { Problem, StepTitle, fieldBox, mainButton } from './parts.tsx';

interface Props {
  title: string;
  details: JobDetails;
  recordingUrl?: string;
  onSave: (details: JobDetails) => Promise<void>;
}

const toList = (text: string) => {
  const items = text.split(',').map((item) => item.trim()).filter(Boolean);
  return items.length > 0 ? items : null;
};

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="font-semibold">{label}</span>
      {hint && <span className="text-cream/80"> ({hint})</span>}
      {children}
    </label>
  );
}

// The whole job as a form. An empty box means "not said".
export function SummaryStep({ title, details, recordingUrl, onSave }: Props) {
  const [transcript, setTranscript] = useState(details.transcript);
  const [niche, setNiche] = useState(details.niche ?? '');
  const [styles, setStyles] = useState(details.styles?.join(', ') ?? '');
  const [pacing, setPacing] = useState<Pacing | ''>(details.pacing ?? '');
  const [length, setLength] = useState(details.length ?? '');
  const [platform, setPlatform] = useState(details.platform ?? '');
  const [deadline, setDeadline] = useState(details.deadline ?? '');
  const [languages, setLanguages] = useState(details.languages?.join(', ') ?? '');
  const [isSaving, setIsSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function save(event: FormEvent) {
    event.preventDefault();
    setIsSaving(true);
    setProblem(null);
    try {
      await onSave({
        transcript,
        language: details.language,
        niche: niche.trim() || null,
        styles: toList(styles),
        pacing: pacing || null,
        length: length.trim() || null,
        platform: platform.trim() || null,
        deadline: deadline || null,
        languages: toList(languages),
      });
    } catch (error) {
      setProblem((error as Error).message);
      setIsSaving(false);
    }
  }

  return (
    <>
      <StepTitle>{title}</StepTitle>
      <p className="mt-2 text-cream/80">Change anything you like. Leave a box empty if it does not matter.</p>
      {recordingUrl && <audio src={recordingUrl} controls aria-label="Your recording" className="mt-5 w-full" />}

      <form onSubmit={(event) => void save(event)} className="mt-6 grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="What you need">
            <textarea
              required
              rows={4}
              maxLength={3000}
              value={transcript}
              onChange={(event) => setTranscript(event.target.value)}
              className={`${fieldBox} py-3`}
            />
          </Field>
        </div>
        <Field label="Topic">
          <input value={niche} maxLength={100} onChange={(event) => setNiche(event.target.value)} className={fieldBox} />
        </Field>
        <Field label="Pace">
          <select
            value={pacing}
            onChange={(event) => setPacing(event.target.value as Pacing | '')}
            className={fieldBox}
          >
            <option value="">Not said</option>
            <option value="slow">Slow</option>
            <option value="medium">Medium</option>
            <option value="fast">Fast</option>
          </select>
        </Field>
        <div className="sm:col-span-2">
          <Field label="Styles" hint="separate with commas">
            <input value={styles} onChange={(event) => setStyles(event.target.value)} className={fieldBox} />
          </Field>
        </div>
        <Field label="Video length">
          <input value={length} maxLength={100} onChange={(event) => setLength(event.target.value)} className={fieldBox} />
        </Field>
        <Field label="Platform">
          <input
            value={platform}
            maxLength={100}
            onChange={(event) => setPlatform(event.target.value)}
            className={fieldBox}
          />
        </Field>
        <Field label="Deadline">
          <input
            type="date"
            min={todayInIndia()}
            value={deadline}
            onChange={(event) => setDeadline(event.target.value)}
            className={fieldBox}
          />
        </Field>
        <Field label="Editor speaks">
          <input value={languages} onChange={(event) => setLanguages(event.target.value)} className={fieldBox} />
        </Field>

        <div className="sm:col-span-2">
          {problem && (
            <Problem>
              <p>{problem}</p>
            </Problem>
          )}
          <button type="submit" disabled={isSaving} className={`${mainButton} mt-3 w-full sm:w-60`}>
            {isSaving ? 'Saving…' : 'Find editors'}
          </button>
        </div>
      </form>
    </>
  );
}
