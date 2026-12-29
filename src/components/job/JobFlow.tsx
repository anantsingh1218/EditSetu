import { useEffect, useRef, useState } from 'react';
import type { Identity } from '../../identity.ts';
import type { JobStartMode } from '../../navigation.ts';
import { sendApi } from '../../sendApi.ts';
import type { Speech } from '../../speech.ts';
import type { Job, JobDescription, JobDetails } from '../../types.ts';
import { DescribeStep } from './DescribeStep.tsx';
import { BackButton, StepTitle, plainButton, quiet } from '../parts.tsx';
import { QuestionStep, type AskedField } from './QuestionStep.tsx';
import { SummaryStep } from './SummaryStep.tsx';

interface Props {
  identity: Identity;
  startText?: string; // an example or search query, put in the typing box
  startMode?: JobStartMode;
  onSaved: (job: Job) => void;
  onBack: () => void;
}

type Step =
  | { name: 'describe' }
  | { name: 'sending' }
  | { name: 'questions'; description: JobDescription; left: AskedField[] }
  | { name: 'summary'; details: JobDetails; byHand: boolean };

const ASKED_FIELDS: AskedField[] = ['length', 'platform', 'deadline'];

export function JobFlow({ identity, startText = '', startMode, onSaved, onBack }: Props) {
  const [step, setStep] = useState<Step>({ name: 'describe' });
  // Kept here, not in a step, so a failure never loses the recording or the text.
  const [speech, setSpeech] = useState<Speech | null>(null);
  const [text, setText] = useState(startText);
  const [problem, setProblem] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);
  // Free the old recording's memory when it is replaced or the creator leaves.
  useEffect(() => () => {
    if (speech) URL.revokeObjectURL(speech.url);
  }, [speech]);

  async function send(source: 'speech' | 'text') {
    const controller = new AbortController();
    request.current = controller;
    setProblem(null);
    setStep({ name: 'sending' });
    try {
      const body = source === 'speech' ? speech!.wav : { text };
      const description = await sendApi<JobDescription>('/api/jobs/describe', identity, body, controller.signal);
      if (controller.signal.aborted) return;
      const left = ASKED_FIELDS.filter((field) => description.details[field] === null);
      if (left.length > 0) setStep({ name: 'questions', description, left });
      else setStep({ name: 'summary', details: description.details, byHand: false });
    } catch (error) {
      if (controller.signal.aborted) return;
      setProblem((error as Error).message);
      setStep({ name: 'describe' });
    }
  }

  function cancel() {
    request.current?.abort();
    setStep({ name: 'describe' });
  }

  function fillByHand() {
    setStep({
      name: 'summary',
      byHand: true,
      details: {
        transcript: text, language: null, niche: null, styles: null, pacing: null,
        length: null, platform: null, deadline: null, languages: null,
      },
    });
  }

  function answer(value: string | null) {
    if (step.name !== 'questions') return;
    const [field, ...left] = step.left;
    const details = { ...step.description.details, [field]: value };
    if (left.length > 0) setStep({ name: 'questions', description: { ...step.description, details }, left });
    else setStep({ name: 'summary', details, byHand: false });
  }

  return (
    <div className="mx-auto max-w-2xl px-4 pt-3 pb-12 sm:px-8 lg:pt-8">
      <BackButton onClick={step.name === 'summary' && step.byHand ? () => setStep({ name: 'describe' }) : onBack} />

      {step.name === 'describe' && (
        <DescribeStep
          speech={speech}
          text={text}
          startMode={startMode}
          problem={problem}
          onSpeech={setSpeech}
          onText={setText}
          onProblem={setProblem}
          onSend={(source) => void send(source)}
          onFillByHand={fillByHand}
        />
      )}

      {step.name === 'sending' && (
        <>
          <StepTitle>Understanding your job…</StepTitle>
          <p className={`mt-2 ${quiet}`}>This usually takes a few seconds. When it is busy, it can take a few minutes.</p>
          <button type="button" onClick={cancel} className={`${plainButton} mt-6`}>
            Cancel
          </button>
        </>
      )}

      {step.name === 'questions' && (
        <QuestionStep
          key={step.left[0]}
          field={step.left[0]}
          texts={step.description.texts}
          onAnswer={answer}
        />
      )}

      {step.name === 'summary' && (
        <SummaryStep
          title={step.byHand ? 'Fill in your job' : 'Check your job'}
          details={step.details}
          recordingUrl={step.byHand ? speech?.url : undefined}
          onSave={async (details) => onSaved(await sendApi<Job>('/api/my/jobs', identity, details))}
        />
      )}
    </div>
  );
}
