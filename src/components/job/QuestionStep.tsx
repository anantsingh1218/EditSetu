import { useState } from 'react';
import { addDays, todayInIndia } from '../../dates.ts';
import type { JobTexts } from '../../types.ts';
import { StepTitle, fieldBox, mainButton, plainButton } from '../parts.tsx';

export type AskedField = 'length' | 'platform' | 'deadline';

interface Props {
  field: AskedField;
  texts: JobTexts; // already in the creator's language
  onAnswer: (value: string | null) => void;
}

// Labels are translated, but the saved values are always ours.
function getQuestion(field: AskedField, texts: JobTexts): { title: string; choices: [label: string, value: string][] } {
  const today = todayInIndia();
  switch (field) {
    case 'length':
      return {
        title: texts.askLength,
        choices: [
          [texts.seconds15, '15 seconds'],
          [texts.seconds30, '30 seconds'],
          [texts.seconds60, '60 seconds'],
        ],
      };
    case 'platform':
      return {
        title: texts.askPlatform,
        choices: ['Instagram Reels', 'YouTube Shorts', 'YouTube'].map((name) => [name, name]),
      };
    case 'deadline':
      return {
        title: texts.askDeadline,
        choices: [
          [texts.tomorrow, addDays(today, 1)],
          [texts.inThreeDays, addDays(today, 3)],
          [texts.inOneWeek, addDays(today, 7)],
        ],
      };
  }
}

export function QuestionStep({ field, texts, onAnswer }: Props) {
  const [typed, setTyped] = useState('');
  const { title, choices } = getQuestion(field, texts);

  return (
    <>
      <StepTitle>{title}</StepTitle>
      <div className="mt-6 grid gap-3">
        {choices.map(([label, value]) => (
          <button key={value} type="button" onClick={() => onAnswer(value)} className={plainButton}>
            {label}
          </button>
        ))}
      </div>
      <form
        className="mt-6"
        onSubmit={(event) => {
          event.preventDefault();
          onAnswer(typed.trim() || null);
        }}
      >
        <label htmlFor="answer" className="font-semibold">
          {field === 'deadline' ? texts.orPickDate : texts.orType}
        </label>
        <div className="flex items-end gap-3">
          <input
            id="answer"
            name="answer"
            autoComplete="off"
            type={field === 'deadline' ? 'date' : 'text'}
            min={field === 'deadline' ? todayInIndia() : undefined}
            maxLength={100}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            className={`${fieldBox} min-w-0`}
          />
          <button type="submit" disabled={typed.trim() === ''} className={mainButton}>
            {texts.next}
          </button>
        </div>
      </form>
      <button
        type="button"
        onClick={() => onAnswer(null)}
        className="mt-6 min-h-12 px-2 font-semibold underline underline-offset-4"
      >
        {texts.skip}
      </button>
    </>
  );
}
