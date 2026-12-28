import express, { Router, type ErrorRequestHandler } from 'express';
import { MAX_OFFER, MAX_REVISIONS } from '../src/brief.ts';
import { todayInIndia } from '../src/dates.ts';
import type { BriefDraft } from '../src/types.ts';
import { MAX_SECONDS, MAX_WAV_BYTES, MIN_SECONDS, SAMPLE_RATE, isSilent, readWav } from '../src/wav.ts';
import { checkContent, draftBrief } from './brief.ts';
import { describeJob, type JobSource } from './describeJob.ts';
import { MAX_TRANSCRIPT, checkJobDetails } from './jobs.ts';
import { matchJob } from './matchJob.ts';
import { getIdentity, identify, only } from './roles.ts';
import type { Store } from './store.ts';
import { needsTranslation, translateBrief } from './translate.ts';

// The steps that use Gemini.
const geminiSteps = { describe: describeJob, match: matchJob, draft: draftBrief, translate: translateBrief };

const isWholeNumber = (value: unknown, low: number, high: number): value is number =>
  Number.isInteger(value) && (value as number) >= low && (value as number) <= high;

// All /api routes. The store and the Gemini steps are passed in, so tests can replace them.
export function createApi(store: Store, steps: Partial<typeof geminiSteps> = {}): Router {
  const { describe, match, draft, translate } = { ...geminiSteps, ...steps };
  // A draft depends only on the job, so it is made once and used for every editor.
  const drafts = new Map<string, Promise<BriefDraft>>();
  const api = Router();

  // Answers depend on who is asking, so they must not be cached.
  api.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  // Open routes: no role needed.
  api.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  api.get('/acting-editors', async (_req, res) => {
    res.json(await store.listEditorOptions()); // names and IDs only
  });

  // Every route below needs a role and an ID.
  api.use(identify(store));

  // The normal feed, or with ?job=ID the feed ordered for one of the caller's own jobs.
  api.get('/feed', only('creator'), async (req, res) => {
    const reels = await store.listFeed();
    if (req.query.job === undefined) {
      res.json(reels);
      return;
    }
    const jobMatch = await store.getMatch(getIdentity(res).id, String(req.query.job));
    if (!jobMatch) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }
    const ordered = jobMatch.flatMap(({ reelId, match: reelMatch }) => {
      const reel = reels.find((item) => item.id === reelId);
      return reel ? [{ ...reel, match: reelMatch }] : [];
    });
    res.json(ordered);
  });

  api.get('/my/reels', only('editor'), async (_req, res) => {
    res.json(await store.listReelsByEditor(getIdentity(res).id));
  });

  api.get('/my/jobs', only('creator'), async (_req, res) => {
    res.json(await store.listJobsByCreator(getIdentity(res).id));
  });

  // Turns a spoken or typed description into job details. Nothing is stored here:
  // the audio stays in memory only until the answer is ready.
  api.post(
    '/jobs/describe',
    only('creator'),
    express.raw({ type: 'audio/wav', limit: MAX_WAV_BYTES }),
    express.json({ limit: '50kb' }),
    async (req, res) => {
      let source: JobSource;

      if (req.is('audio/wav')) {
        const samples = Buffer.isBuffer(req.body) ? readWav(req.body) : null;
        if (!samples) {
          res.status(400).json({ error: 'This is not a recording we can read.' });
          return;
        }
        const seconds = samples.length / SAMPLE_RATE;
        if (seconds < MIN_SECONDS || seconds > MAX_SECONDS) {
          res.status(400).json({ error: `The recording must be between 1 and ${MAX_SECONDS} seconds long.` });
          return;
        }
        if (isSilent(samples)) {
          res.status(422).json({ error: 'We could not hear anything in this recording.' });
          return;
        }
        source = { audio: req.body };
      } else if (req.is('application/json')) {
        const text: unknown = req.body?.text;
        if (typeof text !== 'string' || text.trim() === '' || text.length > MAX_TRANSCRIPT) {
          res.status(400).json({ error: `Write between 1 and ${MAX_TRANSCRIPT} letters.` });
          return;
        }
        source = { text: text.trim() };
      } else {
        res.status(415).json({ error: 'Send a WAV recording or text.' });
        return;
      }

      try {
        const description = await describe(source);
        if (!description) {
          res.status(422).json({ error: 'We could not hear any words in this recording.' });
          return;
        }
        res.json(description);
      } catch (error) {
        console.error('Job description failed:', (error as Error).message);
        res.status(503).json({ error: 'Our helper is busy and could not understand your job right now.' });
      }
    },
  );

  api.post('/my/jobs', only('creator'), express.json({ limit: '50kb' }), async (req, res) => {
    let details;
    try {
      details = checkJobDetails(req.body);
    } catch (error) {
      res.status(400).json({ error: (error as Error).message });
      return;
    }
    if (details.deadline && details.deadline < todayInIndia()) {
      res.status(400).json({ error: 'The deadline has already passed.' });
      return;
    }
    const job = await store.addJob(getIdentity(res).id, details);
    // Ranked once here, so opening the feed again needs no new Gemini calls.
    await store.saveMatch(job.id, await match(details, await store.listFeed(), await store.getEmbeddings()));
    res.status(201).json(job);
  });

  // Drafts a brief for one of the caller's own jobs. Nothing is sent to the editor.
  api.post('/my/jobs/:id/brief', only('creator'), express.json(), async (req, res) => {
    const job = await store.getJob(getIdentity(res).id, String(req.params.id));
    if (!job) {
      res.status(404).json({ error: 'We could not find this job. Please describe it again.' });
      return;
    }
    if (await store.findBrief(job.id, String(req.body?.editorId))) {
      res.status(409).json({ error: 'You have already sent this job to this editor.' });
      return;
    }
    const waiting = drafts.get(job.id) ?? draft(job);
    drafts.set(job.id, waiting);
    const result = await waiting;
    if (result.isPlain) drafts.delete(job.id); // so the next try can ask Gemini again
    res.json(result);
  });

  // Sends the approved brief to one editor.
  api.post('/my/requests', only('creator'), express.json({ limit: '50kb' }), async (req, res) => {
    const { jobId, editorId, offerPrice, revisions } = req.body ?? {};
    const job = await store.getJob(getIdentity(res).id, String(jobId));
    const editor = await store.getEditor(String(editorId));
    if (!job || !editor) {
      res.status(404).json({ error: 'We could not find this job or editor.' });
      return;
    }
    if (!editor.available) {
      res.status(409).json({ error: `${editor.name} is not taking new work right now.` });
      return;
    }
    if (!isWholeNumber(offerPrice, 1, MAX_OFFER)) {
      res.status(400).json({ error: 'Enter your offer in whole rupees.' });
      return;
    }
    if (!isWholeNumber(revisions, 0, MAX_REVISIONS)) {
      res.status(400).json({ error: `Enter a number of revisions from 0 to ${MAX_REVISIONS}.` });
      return;
    }
    let content;
    try {
      content = checkContent(req.body.content);
    } catch (error) {
      res.status(400).json({ error: (error as Error).message });
      return;
    }

    // Saved before translating, so a second tap finds this one and sends nothing.
    const [language] = editor.languages;
    const mustTranslate = needsTranslation(language);
    const { brief, isNew } = await store.addBrief({
      jobId: job.id, editorId: editor.id, editorName: editor.name, content, offerPrice, revisions,
      translation: null, translationStatus: mustTranslate ? 'pending' : 'not needed',
    });
    if (!isNew) {
      res.json(brief);
      return;
    }
    res
      .status(201)
      .json(mustTranslate ? await store.saveTranslation(brief.id, await translate(content, language)) : brief);
  });

  // The chosen editor accepts or declines, once.
  api.post('/my/requests/:id/answer', only('editor'), express.json(), async (req, res) => {
    const status: unknown = req.body?.status;
    if (status !== 'accepted' && status !== 'declined') {
      res.status(400).json({ error: 'Choose Accept or Decline.' });
      return;
    }
    const result = await store.answerBrief(getIdentity(res).id, String(req.params.id), status);
    if (result === 'not found') res.status(404).json({ error: 'Request not found.' });
    else if (result === 'already answered') res.status(409).json({ error: 'You have already answered this request.' });
    else res.json(result);
  });

  // Creators get requests they sent. Editors get requests sent to them.
  api.get('/my/requests', async (_req, res) => {
    const { role, id } = getIdentity(res);
    res.json(
      role === 'creator' ? await store.listBriefsByCreator(id) : await store.listBriefsByEditor(id),
    );
  });

  // Creators can open any profile. Editors can open only their own.
  api.get('/editors/:id', async (req, res) => {
    const caller = getIdentity(res);
    if (caller.role === 'editor' && caller.id !== req.params.id) {
      res.status(403).json({ error: 'You can open only your own profile.' });
      return;
    }
    const editor = await store.getEditor(req.params.id);
    if (!editor) {
      res.status(404).json({ error: 'Editor not found.' });
      return;
    }
    res.json(editor);
  });

  api.use((_req, res) => {
    res.status(404).json({ error: 'Not found.' });
  });

  // Log the details on the server, and send only a plain message out.
  const onError: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) return next(error);
    // The request itself was wrong, for example too large or broken JSON.
    if (error.status === 413) {
      res.status(413).json({ error: 'This is too large to send.' });
      return;
    }
    if (error.status >= 400 && error.status < 500) {
      res.status(error.status).json({ error: 'We could not read this request.' });
      return;
    }
    console.error(error);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  };
  api.use(onError);

  return api;
}
