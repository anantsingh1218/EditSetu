import { useState, type FormEvent, type ReactNode } from 'react';
import { todayInIndia } from '../../dates.ts';
import type { JobDetails, Pacing } from '../../types.ts';
import { Icon } from '../Icon.tsx';
import { Problem, card, StepTitle, fieldBox, mainButton, quiet } from '../parts.tsx';
import { SelectField } from '../ui/SelectField.tsx';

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
      {hint && <span className={quiet}> ({hint})</span>}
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
  const [budget, setBudget] = useState(details.budget ? String(details.budget) : '');
  const [isOpen, setIsOpen] = useState(details.isOpen ?? true);
  const [isSaving, setIsSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function save(event: FormEvent) {
    event.preventDefault();
    const cleanedBudget = budget.replace(/[₹,\s]/g, '');
    let parsedBudget: number | null = null;
    if (cleanedBudget !== '') {
      if (!/^\d+$/.test(cleanedBudget) || Number(cleanedBudget) < 1) {
        setProblem('Enter your budget in whole rupees.');
        return;
      }
      parsedBudget = Number(cleanedBudget);
    }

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
        budget: parsedBudget,
        isOpen,
      });
    } catch (error) {
      setProblem((error as Error).message);
      setIsSaving(false);
    }
  }

  return (
    <>
      <StepTitle>{title}</StepTitle>
      <p className={`mt-2 ${quiet}`}>Change anything you like. Leave a box empty if it does not matter.</p>
      {recordingUrl && <audio src={recordingUrl} controls aria-label="Your recording" className="mt-5 w-full" />}

      <form onSubmit={(event) => void save(event)} className={`${card} mt-6 grid gap-5 sm:grid-cols-2`}>
        <div className="sm:col-span-2">
          <Field label="What you need">
            <textarea
              name="transcript"
              autoComplete="off"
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
          <input name="niche" autoComplete="off" value={niche} maxLength={100} onChange={(event) => setNiche(event.target.value)} className={fieldBox} />
        </Field>
        <SelectField
          label="Pace"
          name="pacing"
          value={pacing}
          onChange={(val) => setPacing(val as Pacing | '')}
          placeholder="Not said"
          options={[
            ['Slow', 'slow'],
            ['Medium', 'medium'],
            ['Fast', 'fast'],
          ]}
        />
        <div className="sm:col-span-2">
          <Field label="Styles" hint="separate with commas">
            <input name="styles" autoComplete="off" value={styles} onChange={(event) => setStyles(event.target.value)} className={fieldBox} />
          </Field>
        </div>
        <Field label="Video length">
          <input name="length" autoComplete="off" value={length} maxLength={100} onChange={(event) => setLength(event.target.value)} className={fieldBox} />
        </Field>
        <Field label="Platform">
          <input
            name="platform"
            autoComplete="off"
            value={platform}
            maxLength={100}
            onChange={(event) => setPlatform(event.target.value)}
            className={fieldBox}
          />
        </Field>
        <Field label="Deadline">
          <input
            name="deadline"
            type="date"
            min={todayInIndia()}
            value={deadline}
            onChange={(event) => setDeadline(event.target.value)}
            className={fieldBox}
          />
        </Field>
        <Field label="Editor speaks">
          <input name="languages" autoComplete="off" value={languages} onChange={(event) => setLanguages(event.target.value)} className={fieldBox} />
        </Field>
        <Field label="Budget (₹)" hint="optional">
          <input
            name="budget"
            inputMode="numeric"
            autoComplete="off"
            placeholder="For example: 2000"
            value={budget}
            onChange={(event) => setBudget(event.target.value)}
            className={fieldBox}
          />
        </Field>
        <div className="sm:col-span-2">
          <div className="flex min-h-12 items-start gap-3">
            <input
              id="post-to-job-board"
              type="checkbox"
              name="isOpen"
              checked={isOpen}
              onChange={(event) => setIsOpen(event.target.checked)}
              className="mt-1 size-6 shrink-0 cursor-pointer accent-indigo-night"
            />
            <label htmlFor="post-to-job-board" className="cursor-pointer">
              <span className="block font-semibold">Post to the Editor Job Board</span>
              <span className={`block text-base ${quiet}`}>
                Let matching editors see this requirement and pitch you with their best edit.
              </span>
            </label>
          </div>
        </div>

        <div className="sm:col-span-2">
          {problem && (
            <Problem>
              <p>{problem}</p>
            </Problem>
          )}
          <button type="submit" disabled={isSaving} className={`${mainButton} mt-3 w-full sm:w-60`}>
            <Icon name="search" />
            {isSaving ? 'Saving…' : 'Find editors'}
          </button>
        </div>
      </form>
    </>
  );
}
