import { createHash, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express, { Router, type ErrorRequestHandler } from 'express';
import { MAX_OFFER, MAX_REVISIONS, MAX_SECTION, SECTIONS } from '../src/brief.ts';
import { todayInIndia } from '../src/dates.ts';
import type { Brief, BriefContent, BriefDraft, PaymentMethod } from '../src/types.ts';
import { MAX_SECONDS, MAX_WAV_BYTES, MIN_SECONDS, SAMPLE_RATE, isSilent, readWav } from '../src/wav.ts';
import {
  clearSessionCookie,
  hashPassword,
  readCookie,
  SESSION_COOKIE,
  setSessionCookie,
  signSession,
  verifyPassword,
  verifySession,
} from './auth.ts';
import { checkContent, draftBrief } from './brief.ts';
import { describeJob, type JobSource } from './describeJob.ts';
import { checkEditorProfile } from './editorProfile.ts';
import { embed, formatAnalysis, type ReelEmbeddings } from './embeddings.ts';
import { analyzeReel, describeError } from './gemini.ts';
import { MAX_TRANSCRIPT, checkJobDetails } from './jobs.ts';
import { logServerError, requestLogger } from './logger.ts';
import { matchJob } from './matchJob.ts';
import { createRateLimiter } from './rateLimit.ts';
import { getIdentity, identify, only } from './roles.ts';
import type { Store } from './store.ts';
import { needsTranslation, translateBrief, translateText } from './translate.ts';
import {
  CHAT_UPLOAD_DIR,
  checkReelTitle,
  DELIVERY_DIR,
  isMp4,
  MAX_REEL_BYTES,
  resolveChatExtension,
  saveChatAttachment,
  saveDeliveryVideo,
  saveUploadedReel,
  UPLOAD_DIR,
} from './uploads.ts';
import { verifyReelAuthenticity, type ProofType } from './verifyReel.ts';

// The steps that use Gemini.
const geminiSteps = {
  describe: describeJob,
  match: matchJob,
  draft: draftBrief,
  translate: translateBrief,
  analyze: analyzeReel,
  embed,
  verify: verifyReelAuthenticity,
};

const isWholeNumber = (value: unknown, low: number, high: number): value is number =>
  Number.isInteger(value) && (value as number) >= low && (value as number) <= high;

// Caps how many job drafts stay in memory so the server cannot grow without limit.
const MAX_DRAFTS = 200;

// Stores one item in a Map and removes the oldest entries past the limit.
// JavaScript Maps keep insertion order, so re-inserting moves a key to the newest spot.
export function setBounded<K, V>(cache: Map<K, V>, key: K, value: V, limit = MAX_DRAFTS): void {
  cache.delete(key);
  cache.set(key, value);
  while (cache.size > limit) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

export interface ApiOptions {
  authSecret?: string;
  storageMode?: 'memory' | 'file' | 'firestore';
}

// All /api routes. The store and the Gemini steps are passed in, so tests can replace them.
export function createApi(
  store: Store,
  steps: Partial<typeof geminiSteps> = {},
  options: ApiOptions = {},
): Router {
  const { describe, match, draft, translate, analyze, embed: embedInput, verify } = { ...geminiSteps, ...steps };
  const authSecret = (options.authSecret ?? process.env.AUTH_SECRET)?.trim() || undefined;
  // A draft depends only on the job, so it is made once and used for every editor.
  const drafts = new Map<string, Promise<BriefDraft>>();
  // Keeps two simultaneous translation retries for the same brief to one Gemini call.
  const retryingTranslations = new Map<string, Promise<Brief>>();
  // Tracks in-flight background reel analyses so duplicate triggers are skipped.
  const analysingReels = new Set<string>();
  const api = Router();
  const TEN_MINUTES_MS = 10 * 60_000;
  const limitDescribe = createRateLimiter({ windowMs: TEN_MINUTES_MS, max: 15 });
  const limitCreateJob = createRateLimiter({ windowMs: TEN_MINUTES_MS, max: 20 });
  const limitDraft = createRateLimiter({ windowMs: TEN_MINUTES_MS, max: 30 });
  const limitSend = createRateLimiter({ windowMs: TEN_MINUTES_MS, max: 30 });
  const limitTranslate = createRateLimiter({ windowMs: TEN_MINUTES_MS, max: 15 });
  const limitUpload = createRateLimiter({ windowMs: TEN_MINUTES_MS, max: 10 });

  async function processReelInBackground(reelId: string, title: string, filePath: string): Promise<void> {
    if (analysingReels.has(reelId)) return;
    analysingReels.add(reelId);
    try {
      const { analysis } = await analyze(filePath);
      const embeddings: ReelEmbeddings = {};
      try {
        embeddings.video = await embedInput({ video: await readFile(filePath) }, 60_000);
      } catch (error) {
        console.warn(`  Video embedding skipped for ${reelId}: ${describeError(error)}`);
      }
      try {
        embeddings.text = await embedInput(formatAnalysis(title, analysis), 60_000);
        embeddings.textFrom = new Date().toISOString();
      } catch (error) {
        console.warn(`  Text embedding skipped for ${reelId}: ${describeError(error)}`);
      }
      await store.saveReelAnalysis(reelId, analysis, embeddings);
    } catch (error) {
      console.warn(`  Background reel analysis failed for ${reelId}: ${describeError(error)}`);
    } finally {
      analysingReels.delete(reelId);
    }
  }

  // Answers depend on who is asking, so they must not be cached.
  api.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  api.use(requestLogger());

  // Open routes: no role needed.
  api.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      authMode: authSecret ? 'session' : 'demo',
      storage: options.storageMode ?? 'memory',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });
  api.get('/acting-editors', async (_req, res) => {
    res.json(await store.listEditorOptions()); // names and IDs only
  });

  // Session auth endpoints (active when AUTH_SECRET is configured).
  // Raw internal user IDs stay encrypted inside the HttpOnly cookie and are never sent to the browser.
  api.get('/auth/me', (req, res) => {
    if (!authSecret) {
      res.json({ mode: 'demo', user: null });
      return;
    }
    const identity = verifySession(readCookie(req, SESSION_COOKIE), authSecret);
    res.json({
      mode: 'session',
      user: identity ? { role: identity.role, name: identity.name ?? '', email: identity.email ?? '' } : null,
    });
  });

  const limitAuth = createRateLimiter({ windowMs: TEN_MINUTES_MS, max: 20 });

  api.post('/auth/register', limitAuth, express.json({ limit: '10kb' }), async (req, res) => {
    if (!authSecret) {
      res.status(503).json({ error: 'Account sign-in is not enabled on this server.' });
      return;
    }
    const email: unknown = req.body?.email;
    const password: unknown = req.body?.password;
    const name: unknown = req.body?.name;
    const role: unknown = req.body?.role;
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }
    if (typeof name !== 'string' || name.trim() === '' || name.trim().length > 80) {
      res.status(400).json({ error: 'Enter your name.' });
      return;
    }
    if (role !== 'creator' && role !== 'editor') {
      res.status(400).json({ error: 'Choose Creator or Editor.' });
      return;
    }
    const created = await store.addUser({
      email: email.trim().toLowerCase(),
      name: name.trim(),
      role,
      passwordHash: hashPassword(password),
    });
    if (created === 'exists') {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    setSessionCookie(
      res,
      signSession({ role: created.role, id: created.id, name: created.name, email: created.email }, authSecret),
    );
    res.status(201).json({ role: created.role, name: created.name, email: created.email });
  });

  api.post('/auth/login', limitAuth, express.json({ limit: '10kb' }), async (req, res) => {
    if (!authSecret) {
      res.status(503).json({ error: 'Account sign-in is not enabled on this server.' });
      return;
    }
    const email: unknown = req.body?.email;
    const password: unknown = req.body?.password;
    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Enter your email and password.' });
      return;
    }
    const user = await store.findUserByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Email or password is wrong.' });
      return;
    }
    setSessionCookie(
      res,
      signSession({ role: user.role, id: user.id, name: user.name, email: user.email }, authSecret),
    );
    res.json({ role: user.role, name: user.name, email: user.email });
  });

  api.post('/auth/logout', (_req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // Account settings for signed-in users (name & password updates).
  api.post('/auth/profile', limitAuth, express.json({ limit: '5kb' }), async (req, res) => {
    if (!authSecret) {
      res.status(503).json({ error: 'Account sign-in is not enabled on this server.' });
      return;
    }
    const session = verifySession(readCookie(req, SESSION_COOKIE), authSecret);
    if (!session) {
      res.status(401).json({ error: 'Please sign in first.' });
      return;
    }
    const name: unknown = req.body?.name;
    if (typeof name !== 'string' || name.trim() === '' || name.trim().length > 80) {
      res.status(400).json({ error: 'Enter a valid name (1 to 80 characters).' });
      return;
    }
    const updated = await store.updateUserName(session.id, name.trim());
    if (!updated) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    setSessionCookie(
      res,
      signSession({ role: updated.role, id: updated.id, name: updated.name, email: updated.email }, authSecret),
    );
    res.json({ role: updated.role, name: updated.name, email: updated.email });
  });

  api.post('/auth/password', limitAuth, express.json({ limit: '5kb' }), async (req, res) => {
    if (!authSecret) {
      res.status(503).json({ error: 'Account sign-in is not enabled on this server.' });
      return;
    }
    const session = verifySession(readCookie(req, SESSION_COOKIE), authSecret);
    if (!session) {
      res.status(401).json({ error: 'Please sign in first.' });
      return;
    }
    const currentPassword: unknown = req.body?.currentPassword;
    const newPassword: unknown = req.body?.newPassword;
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
      res.status(400).json({ error: 'Enter both your current and new password.' });
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be between 8 and 128 characters.' });
      return;
    }
    const user = await store.findUserById(session.id);
    if (!user || !verifyPassword(currentPassword, user.passwordHash)) {
      res.status(401).json({ error: 'Current password is wrong.' });
      return;
    }
    await store.updateUserPassword(user.id, hashPassword(newPassword));
    res.json({ ok: true });
  });

  // Every route below needs a role and an ID (or a signed session cookie when AUTH_SECRET is set).
  api.use(identify(store, { authSecret }));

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

  // Uploads an MP4 reel for the signed-in editor and runs Gemini analysis in the background.
  api.post(
    '/my/reels',
    only('editor'),
    limitUpload,
    express.raw({ type: 'video/mp4', limit: MAX_REEL_BYTES }),
    async (req, res) => {
      if (!req.is('video/mp4') || !Buffer.isBuffer(req.body)) {
        res.status(415).json({ error: 'Upload an MP4 video file.' });
        return;
      }
      if (!isMp4(req.body)) {
        res.status(400).json({ error: 'This file is not a valid MP4 video.' });
        return;
      }
      let title;
      try {
        title = checkReelTitle(req.query.title);
      } catch (error) {
        res.status(400).json({ error: (error as Error).message });
        return;
      }
      const reelId = `reel-${randomUUID()}`;
      const { filePath, videoUrl } = await saveUploadedReel(reelId, req.body);
      const reel = await store.addReel({
        id: reelId,
        editorId: getIdentity(res).id,
        videoUrl,
        title,
        analysis: null,
      });
      void processReelInBackground(reel.id, reel.title, filePath);
      res.status(201).json(reel);
    },
  );

  // Lets an editor manually trigger analysis for one of their own unanalysed reels.
  api.post('/my/reels/:id/analyze', only('editor'), limitUpload, async (req, res) => {
    const reels = await store.listReelsByEditor(getIdentity(res).id);
    const reel = reels.find((item) => item.id === String(req.params.id));
    if (!reel) {
      res.status(404).json({ error: 'Reel not found.' });
      return;
    }
    if (reel.analysis) {
      res.json({ status: 'ready', reel });
      return;
    }
    const filePath = reel.videoUrl.startsWith('/uploads/reels/')
      ? path.join(UPLOAD_DIR, path.basename(reel.videoUrl))
      : path.join(import.meta.dirname, '../public', reel.videoUrl);
    void processReelInBackground(reel.id, reel.title, filePath);
    res.status(202).json({ status: 'processing', reel });
  });

  // Verifies a reel using a temporary raw clip or editing timeline clip.
  // The proof file is deleted right after Gemini checks it and is never shown to creators.
  api.post(
    '/my/reels/:id/verify',
    only('editor'),
    limitUpload,
    express.raw({ type: 'video/mp4', limit: MAX_REEL_BYTES }),
    async (req, res) => {
      if (!req.is('video/mp4') || !Buffer.isBuffer(req.body)) {
        res.status(415).json({ error: 'Upload an MP4 proof clip.' });
        return;
      }
      if (!isMp4(req.body)) {
        res.status(400).json({ error: 'This file is not a valid MP4 video.' });
        return;
      }
      const proofType: ProofType = req.query.proofType === 'timeline' ? 'timeline' : 'raw_clip';
      const reels = await store.listReelsByEditor(getIdentity(res).id);
      const reel = reels.find((item) => item.id === String(req.params.id));
      if (!reel) {
        res.status(404).json({ error: 'Reel not found.' });
        return;
      }

      const reelPath = reel.videoUrl.startsWith('/uploads/reels/')
        ? path.join(UPLOAD_DIR, path.basename(reel.videoUrl))
        : path.join(import.meta.dirname, '../public', reel.videoUrl);

      // Cheap anti-cheat check: refuse if the proof file is byte-for-byte identical to the finished reel.
      const reelBytes = await readFile(reelPath);
      const reelHash = createHash('sha256').update(reelBytes).digest('hex');
      const proofHash = createHash('sha256').update(req.body).digest('hex');
      if (reelHash === proofHash) {
        res.status(400).json({ error: 'Upload a raw clip or timeline recording, not the same finished reel.' });
        return;
      }

      const tempProofPath = path.join(tmpdir(), `editsetu-proof-${randomUUID()}.mp4`);
      try {
        await writeFile(tempProofPath, req.body);
        const verification = await verify(reelPath, tempProofPath, proofType);
        const updated = await store.saveReelVerification(reel.id, verification);
        res.json(updated);
      } catch (error) {
        logServerError('reel_verification_failed', error);
        res.status(503).json({ error: 'Could not verify this clip right now. Please try again.' });
      } finally {
        await unlink(tempProofPath).catch(() => {});
      }
    },
  );

  api.get('/my/profile', only('editor'), async (_req, res) => {
    const editor = await store.getEditor(getIdentity(res).id);
    if (!editor) {
      res.status(404).json({ error: 'Editor not found.' });
      return;
    }
    res.json(editor);
  });

  // Editors can update their own profile details and availability.
  api.post('/my/profile', only('editor'), express.json({ limit: '10kb' }), async (req, res) => {
    let update;
    try {
      update = checkEditorProfile(req.body);
    } catch (error) {
      res.status(400).json({ error: (error as Error).message });
      return;
    }
    const updated = await store.updateEditor(getIdentity(res).id, update);
    if (!updated) {
      res.status(404).json({ error: 'Editor not found.' });
      return;
    }
    res.json(updated);
  });

  api.get('/my/jobs', only('creator'), async (_req, res) => {
    res.json(await store.listJobsByCreator(getIdentity(res).id));
  });

  // Closes an open requirement posted to the Editor Job Board.
  api.post('/my/jobs/:id/close', only('creator'), async (req, res) => {
    const closed = await store.closeJob(getIdentity(res).id, String(req.params.id));
    if (!closed) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }
    res.json(closed);
  });

  // Open creator requirements visible to editors (never exposes creator IDs).
  api.get('/jobs/open', only('editor'), async (_req, res) => {
    res.json(await store.listOpenJobs());
  });

  // Creators see incoming editor pitches on their open jobs; editors see pitches they sent.
  api.get('/my/pitches', async (_req, res) => {
    const { role, id } = getIdentity(res);
    res.json(role === 'creator' ? await store.listPitchesByCreator(id) : await store.listPitchesByEditor(id));
  });

  // An editor pitches for an open creator requirement, optionally attaching one of their own edits.
  api.post('/jobs/:id/pitches', only('editor'), limitSend, express.json({ limit: '10kb' }), async (req, res) => {
    const editorId = getIdentity(res).id;
    const editor = await store.getEditor(editorId);
    if (!editor) {
      res.status(404).json({ error: 'Editor not found.' });
      return;
    }
    const { proposedPrice, turnaroundDays, note, sampleReelId } = req.body ?? {};
    if (!isWholeNumber(proposedPrice, 1, MAX_OFFER)) {
      res.status(400).json({ error: 'Enter your proposed price in whole rupees.' });
      return;
    }
    if (!isWholeNumber(turnaroundDays, 1, 60)) {
      res.status(400).json({ error: 'Enter a turnaround time from 1 to 60 days.' });
      return;
    }
    if (typeof note !== 'string' || note.trim().length < 5 || note.trim().length > 600) {
      res.status(400).json({ error: 'Write a short pitch note (5 to 600 characters).' });
      return;
    }

    let sample: { id: string; videoUrl: string; title: string } | null = null;
    if (typeof sampleReelId === 'string' && sampleReelId.trim() !== '') {
      const ownReels = await store.listReelsByEditor(editorId);
      const found = ownReels.find((reel) => reel.id === sampleReelId.trim());
      if (!found) {
        res.status(400).json({ error: 'Choose one of your own edits as a sample.' });
        return;
      }
      sample = { id: found.id, videoUrl: found.videoUrl, title: found.title };
    }

    const result = await store.addPitch({
      jobId: String(req.params.id),
      editorId,
      editorName: editor.name,
      sampleReelId: sample?.id ?? null,
      sampleVideoUrl: sample?.videoUrl ?? null,
      sampleTitle: sample?.title ?? null,
      proposedPrice,
      turnaroundDays,
      note: note.trim(),
    });
    if (result === 'job closed') res.status(409).json({ error: 'This requirement is no longer open.' });
    else if (result === 'already pitched') res.status(409).json({ error: 'You have already pitched for this job.' });
    else res.status(201).json(result);
  });

  // Creator hires directly from an editor pitch (creates an accepted request & closes the open job).
  api.post('/my/pitches/:id/hire', only('creator'), async (req, res) => {
    const result = await store.hireFromPitch(getIdentity(res).id, String(req.params.id));
    if (result === 'not found') res.status(404).json({ error: 'Pitch not found.' });
    else if (result === 'already handled') res.status(409).json({ error: 'This pitch has already been handled.' });
    else res.status(201).json(result);
  });

  api.post('/my/pitches/:id/decline', only('creator'), async (req, res) => {
    const result = await store.declinePitch(getIdentity(res).id, String(req.params.id));
    if (result === 'not found') res.status(404).json({ error: 'Pitch not found.' });
    else if (result === 'already handled') res.status(409).json({ error: 'This pitch has already been handled.' });
    else res.json(result);
  });

  // Turns a spoken or typed description into job details. Nothing is stored here:
  // the audio stays in memory only until the answer is ready.
  api.post(
    '/jobs/describe',
    only('creator'),
    limitDescribe,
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

  api.post('/my/jobs', only('creator'), limitCreateJob, express.json({ limit: '50kb' }), async (req, res) => {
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
  api.post('/my/jobs/:id/brief', only('creator'), limitDraft, express.json(), async (req, res) => {
    const job = await store.getJob(getIdentity(res).id, String(req.params.id));
    if (!job) {
      res.status(404).json({ error: 'We could not find this job. Please describe it again.' });
      return;
    }
    const editorId: unknown = req.body?.editorId;
    const editor = typeof editorId === 'string' ? await store.getEditor(editorId) : null;
    if (!editor) {
      res.status(404).json({ error: 'We could not find this editor.' });
      return;
    }
    if (!editor.available) {
      res.status(409).json({ error: `${editor.name} is not taking new work right now.` });
      return;
    }
    if (await store.findBrief(job.id, editor.id)) {
      res.status(409).json({ error: 'You have already sent this job to this editor.' });
      return;
    }
    const waiting = drafts.get(job.id) ?? draft(job);
    setBounded(drafts, job.id, waiting);
    try {
      const result = await waiting;
      if (result.isPlain && drafts.get(job.id) === waiting) drafts.delete(job.id); // so the next try can ask Gemini again
      res.json(result);
    } catch (error) {
      if (drafts.get(job.id) === waiting) drafts.delete(job.id);
      throw error;
    }
  });

  // Saved pitch drafts: creators can save an unfinished pitch and resume it later.
  api.get('/my/drafts', only('creator'), async (_req, res) => {
    res.json(await store.listPitchDrafts(getIdentity(res).id));
  });

  api.post('/my/drafts', only('creator'), express.json({ limit: '50kb' }), async (req, res) => {
    const { jobId, editorId, offerPrice = '', revisions = '', paymentMethod = 'wallet' } = req.body ?? {};
    const creatorId = getIdentity(res).id;
    const job = await store.getJob(creatorId, String(jobId));
    const editor = await store.getEditor(String(editorId));
    if (!job || !editor) {
      res.status(404).json({ error: 'We could not find this job or editor.' });
      return;
    }
    const rawContent = (req.body?.content ?? {}) as Record<string, unknown>;
    const content = {} as BriefContent;
    for (const [key] of SECTIONS) {
      const text = rawContent[key];
      content[key] = typeof text === 'string' ? text.slice(0, MAX_SECTION) : '';
    }
    const method: PaymentMethod = paymentMethod === 'upi' ? 'upi' : 'wallet';
    const saved = await store.savePitchDraft(creatorId, {
      jobId: job.id,
      editorId: editor.id,
      editorName: editor.name,
      content,
      offerPrice: typeof offerPrice === 'string' ? offerPrice.slice(0, 20) : String(offerPrice ?? '').slice(0, 20),
      revisions: typeof revisions === 'string' ? revisions.slice(0, 10) : String(revisions ?? '').slice(0, 10),
      paymentMethod: method,
    });
    res.json(saved);
  });

  api.delete('/my/drafts/:jobId/:editorId', only('creator'), async (req, res) => {
    await store.deletePitchDraft(getIdentity(res).id, String(req.params.jobId), String(req.params.editorId));
    res.json({ ok: true });
  });

  // Sends the approved brief to one editor.
  api.post('/my/requests', only('creator'), limitSend, express.json({ limit: '50kb' }), async (req, res) => {
    const { jobId, editorId, offerPrice, revisions, paymentMethod } = req.body ?? {};
    const creatorId = getIdentity(res).id;
    const job = await store.getJob(creatorId, String(jobId));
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
    const method: PaymentMethod = paymentMethod === 'upi' ? 'upi' : 'wallet';
    const { brief, isNew } = await store.addBrief({
      jobId: job.id, editorId: editor.id, editorName: editor.name, content, offerPrice, revisions,
      translation: null, translationStatus: mustTranslate ? 'pending' : 'not needed',
      paymentMethod: method,
      paymentStatus: 'unpaid',
      upiReference: null,
      editorUpiId: editor.upiId ?? null,
    });
    if (!isNew) {
      res.json(brief);
      return;
    }
    await store.deletePitchDraft(creatorId, job.id, editor.id);
    res
      .status(201)
      .json(mustTranslate ? await store.saveTranslation(brief.id, await translate(content, language)) : brief);
  });

  // Retries a failed translation, for the creator who sent it or the chosen editor.
  api.post('/my/requests/:id/translate', limitTranslate, async (req, res) => {
    const { role, id } = getIdentity(res);
    const brief = await store.getBriefForCaller(role, id, String(req.params.id));
    if (!brief) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    const inFlight = retryingTranslations.get(brief.id);
    if (inFlight) {
      res.json(await inFlight);
      return;
    }
    if (brief.translationStatus === 'ready' || brief.translationStatus === 'not needed') {
      res.json(brief);
      return;
    }
    if (brief.translationStatus === 'pending') {
      res.status(409).json({ error: 'Translation is already in progress.' });
      return;
    }
    const editor = await store.getEditor(brief.editorId);
    const [language] = editor?.languages ?? [];
    if (!needsTranslation(language)) {
      res.json(brief);
      return;
    }
    const task = translate(brief.content, language)
      .then((translation) => store.saveTranslation(brief.id, translation))
      .finally(() => retryingTranslations.delete(brief.id));
    retryingTranslations.set(brief.id, task);
    res.json(await task);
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

  // Chat messages for an accepted request (accessible only to the owning creator and chosen editor).
  api.get('/my/requests/:id/messages', async (req, res) => {
    const { role, id } = getIdentity(res);
    const brief = await store.getBriefForCaller(role, id, String(req.params.id));
    if (!brief) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    res.json(await store.listMessages(brief.id));
  });

  api.post('/my/requests/:id/messages', express.json({ limit: '10kb' }), async (req, res) => {
    const { role, id } = getIdentity(res);
    const brief = await store.getBriefForCaller(role, id, String(req.params.id));
    if (!brief) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    if (brief.status !== 'accepted') {
      res.status(409).json({ error: 'Chat opens once the editor accepts the request.' });
      return;
    }
    const raw: unknown = req.body?.text;
    if (typeof raw !== 'string' || raw.trim() === '' || raw.trim().length > 1000) {
      res.status(400).json({ error: 'Write a message between 1 and 1000 characters.' });
      return;
    }
    res.status(201).json(await store.addMessage(brief.id, role, raw.trim()));
  });

  // Draft video deliveries and creator reviews on an accepted request.
  api.get('/my/requests/:id/deliveries', async (req, res) => {
    const { role, id } = getIdentity(res);
    const brief = await store.getBriefForCaller(role, id, String(req.params.id));
    if (!brief) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    await store.autoApproveStaleDeliveries(brief.id);
    res.json(await store.listDeliveries(brief.id));
  });

  // Authenticated delivery video streaming & post-payment download.
  api.get('/my/requests/:id/deliveries/:deliveryId/video', async (req, res) => {
    const { role, id } = getIdentity(res);
    const brief = await store.getBriefForCaller(role, id, String(req.params.id));
    if (!brief) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    const deliveries = await store.listDeliveries(brief.id);
    const delivery = deliveries.find((item) => item.id === String(req.params.deliveryId));
    if (!delivery) {
      res.status(404).json({ error: 'Delivery not found.' });
      return;
    }
    const wantDownload = req.query.download === '1';
    if (wantDownload && (delivery.status !== 'approved' || brief.paymentStatus !== 'paid')) {
      res.status(403).json({ error: 'Final download unlocks once the video is approved and payment has reached the editor.' });
      return;
    }
    const safeId = path.basename(delivery.id);
    const filePath = path.join(DELIVERY_DIR, `${safeId}.mp4`);
    if (!existsSync(filePath)) {
      res.status(404).json({ error: 'Delivery video file not found.' });
      return;
    }
    if (wantDownload) {
      res.set('Content-Disposition', `attachment; filename="editsetu-final-v${delivery.version}.mp4"`);
    }
    res.sendFile(filePath);
  });

  api.post(
    '/my/requests/:id/deliveries',
    only('editor'),
    limitUpload,
    express.raw({ type: 'video/mp4', limit: MAX_REEL_BYTES }),
    async (req, res) => {
      if (!req.is('video/mp4') || !Buffer.isBuffer(req.body)) {
        res.status(415).json({ error: 'Upload an MP4 video file.' });
        return;
      }
      if (!isMp4(req.body)) {
        res.status(400).json({ error: 'This file is not a valid MP4 video.' });
        return;
      }
      const brief = await store.getBriefForCaller('editor', getIdentity(res).id, String(req.params.id));
      if (!brief) {
        res.status(404).json({ error: 'Request not found.' });
        return;
      }
      if (brief.status !== 'accepted') {
        res.status(409).json({ error: 'You can upload drafts only for accepted requests.' });
        return;
      }
      const existing = await store.listDeliveries(brief.id);
      if (existing.some((item) => item.status === 'approved')) {
        res.status(409).json({ error: 'This project is already approved and completed.' });
        return;
      }
      const note = typeof req.query.note === 'string' ? req.query.note.trim().slice(0, 300) : '';
      const deliveryId = randomUUID();
      await saveDeliveryVideo(deliveryId, req.body);
      const videoUrl = `/api/my/requests/${encodeURIComponent(brief.id)}/deliveries/${encodeURIComponent(deliveryId)}/video`;
      res.status(201).json(await store.addDelivery(brief.id, deliveryId, videoUrl, note));
    },
  );

  // Order lifecycle: editor requests deadline extension; creator approves/declines or cancels with automatic refund.
  api.post('/my/requests/:id/extension', only('editor'), express.json({ limit: '5kb' }), async (req, res) => {
    const requestedDeadline = typeof req.body?.requestedDeadline === 'string' ? req.body.requestedDeadline.trim() : '';
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(requestedDeadline)) {
      res.status(400).json({ error: 'Pick a valid new deadline date.' });
      return;
    }
    if (reason.length < 3 || reason.length > 300) {
      res.status(400).json({ error: 'Explain the extension reason in 3 to 300 characters.' });
      return;
    }
    const result = await store.requestDeadlineExtension(
      getIdentity(res).id,
      String(req.params.id),
      requestedDeadline,
      reason,
    );
    if (result === 'not found') res.status(404).json({ error: 'Order not found.' });
    else if (result === 'invalid state') res.status(409).json({ error: 'Only active orders can request an extension.' });
    else res.json(result);
  });

  api.post('/my/requests/:id/extension/answer', only('creator'), express.json({ limit: '5kb' }), async (req, res) => {
    const decision = req.body?.decision;
    if (decision !== 'approved' && decision !== 'declined') {
      res.status(400).json({ error: 'Choose Approve or Decline.' });
      return;
    }
    const result = await store.answerDeadlineExtension(getIdentity(res).id, String(req.params.id), decision);
    if (result === 'not found') res.status(404).json({ error: 'Order not found.' });
    else if (result === 'invalid state') res.status(409).json({ error: 'No pending extension request found.' });
    else res.json(result);
  });

  api.post('/my/requests/:id/cancel', only('creator'), async (req, res) => {
    const result = await store.cancelBriefWithRefund(getIdentity(res).id, String(req.params.id));
    if (result === 'not found') res.status(404).json({ error: 'Order not found.' });
    else if (result === 'invalid state') {
      res.status(409).json({ error: 'This order cannot be cancelled (it may already be completed or closed).' });
    } else res.json(result);
  });

  // Frame-accurate timestamped review notes on a draft delivery (creator & editor).
  api.post('/my/requests/:id/deliveries/:deliveryId/comments', express.json({ limit: '5kb' }), async (req, res) => {
    const { role, id } = getIdentity(res);
    const brief = await store.getBriefForCaller(role, id, String(req.params.id));
    if (!brief) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    const timestampSeconds = Number(req.body?.timestampSeconds);
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!Number.isFinite(timestampSeconds) || timestampSeconds < 0 || timestampSeconds > 36000) {
      res.status(400).json({ error: 'Invalid video timestamp.' });
      return;
    }
    if (text.length < 1 || text.length > 500) {
      res.status(400).json({ error: 'Write a review note between 1 and 500 characters.' });
      return;
    }
    const result = await store.addDeliveryComment(
      brief.id,
      String(req.params.deliveryId),
      role,
      timestampSeconds,
      text,
    );
    if (result === 'not found') res.status(404).json({ error: 'Delivery not found.' });
    else res.status(201).json(result);
  });

  api.post(
    '/my/requests/:id/deliveries/:deliveryId/comments/:commentId/resolve',
    express.json({ limit: '2kb' }),
    async (req, res) => {
      const { role, id } = getIdentity(res);
      const brief = await store.getBriefForCaller(role, id, String(req.params.id));
      if (!brief) {
        res.status(404).json({ error: 'Request not found.' });
        return;
      }
      if (typeof req.body?.resolved !== 'boolean') {
        res.status(400).json({ error: 'Specify resolved status.' });
        return;
      }
      const result = await store.toggleDeliveryCommentResolved(
        brief.id,
        String(req.params.deliveryId),
        String(req.params.commentId),
        req.body.resolved,
      );
      if (result === 'not found') res.status(404).json({ error: 'Review note not found.' });
      else res.json(result);
    },
  );

  api.post('/my/requests/:id/deliveries/:deliveryId/review', only('creator'), express.json({ limit: '10kb' }), async (req, res) => {
    const brief = await store.getBriefForCaller('creator', getIdentity(res).id, String(req.params.id));
    if (!brief) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    const decision: unknown = req.body?.decision;
    if (decision !== 'approved' && decision !== 'revision_requested') {
      res.status(400).json({ error: 'Choose Approve or Request revision.' });
      return;
    }
    let revisionNote: string | null = null;
    if (decision === 'revision_requested') {
      const raw: unknown = req.body?.revisionNote;
      if (typeof raw !== 'string' || raw.trim() === '' || raw.trim().length > 500) {
        res.status(400).json({ error: 'Explain what you want changed (1 to 500 characters).' });
        return;
      }
      revisionNote = raw.trim();
    }
    const result = await store.reviewDelivery(
      brief.id,
      String(req.params.deliveryId),
      decision,
      revisionNote,
      brief.revisions,
    );
    if (result === 'not found') res.status(404).json({ error: 'Draft not found.' });
    else if (result === 'already reviewed') res.status(409).json({ error: 'You have already reviewed this draft.' });
    else if (result === 'no revisions left') {
      res.status(409).json({ error: 'All agreed revisions for this brief have been used.' });
    } else {
      // Automatically release wallet escrow to the editor when the creator approves the final cut.
      if (decision === 'approved') await store.releaseEscrow(brief.id);
      res.json(result);
    }
  });

  // In-app wallet (demo/pilot credits + escrow ledger) and Direct UPI confirmation routes.
  api.get('/my/wallet', async (_req, res) => {
    const { role, id } = getIdentity(res);
    res.json(await store.getWallet(id, role));
  });

  api.post('/my/wallet/topup', only('creator'), express.json({ limit: '5kb' }), async (req, res) => {
    const amount: unknown = req.body?.amount;
    if (!isWholeNumber(amount, 100, 100_000)) {
      res.status(400).json({ error: 'Add between ₹100 and ₹1,00,000 in demo credits.' });
      return;
    }
    res.json(await store.topUpWallet(getIdentity(res).id, amount, 'Added demo credits'));
  });

  api.post('/my/requests/:id/escrow', only('creator'), async (req, res) => {
    const result = await store.holdEscrow(getIdentity(res).id, String(req.params.id));
    if (result === 'not found') res.status(404).json({ error: 'Request not found.' });
    else if (result === 'invalid state') res.status(409).json({ error: 'Wallet payment can only be held once on an accepted unpaid request.' });
    else if (result === 'insufficient balance') res.status(409).json({ error: 'Not enough wallet balance. Add demo credits first.' });
    else res.json(result);
  });

  api.post('/my/requests/:id/upi', only('creator'), express.json({ limit: '5kb' }), async (req, res) => {
    const raw: unknown = req.body?.reference;
    if (typeof raw !== 'string' || !/^[a-zA-Z0-9-]{6,32}$/.test(raw.trim())) {
      res.status(400).json({ error: 'Enter a valid UPI reference / UTR number (6 to 32 letters or digits).' });
      return;
    }
    const result = await store.submitUpiReference(getIdentity(res).id, String(req.params.id), raw.trim());
    if (result === 'not found') res.status(404).json({ error: 'Request not found.' });
    else if (result === 'invalid state') res.status(409).json({ error: 'UPI payment can only be submitted on an accepted unpaid request.' });
    else res.json(result);
  });

  api.post('/my/requests/:id/upi/confirm', only('editor'), async (req, res) => {
    const result = await store.confirmUpiPayment(getIdentity(res).id, String(req.params.id));
    if (result === 'not found') res.status(404).json({ error: 'Request not found.' });
    else if (result === 'invalid state') res.status(409).json({ error: 'No UPI reference is waiting for confirmation.' });
    else res.json(result);
  });

  // Logs a moderation report for stolen reels or abusive profiles.
  api.post('/reports', limitAuth, express.json({ limit: '5kb' }), async (req, res) => {
    const targetType: unknown = req.body?.targetType;
    const targetId: unknown = req.body?.targetId;
    const reason: unknown = req.body?.reason;
    if (targetType !== 'reel' && targetType !== 'editor') {
      res.status(400).json({ error: 'Choose what you are reporting.' });
      return;
    }
    if (typeof targetId !== 'string' || targetId.trim() === '' || targetId.length > 100) {
      res.status(400).json({ error: 'Missing item to report.' });
      return;
    }
    if (typeof reason !== 'string' || reason.trim().length < 5 || reason.trim().length > 500) {
      res.status(400).json({ error: 'Please explain the issue (5 to 500 characters).' });
      return;
    }
    const saved = await store.addReport({
      targetType,
      targetId: targetId.trim(),
      reporterRole: getIdentity(res).role,
      reason: reason.trim(),
    });
    res.status(201).json(saved);
  });

  // Verified review on a completed request (one per approved brief).
  api.get('/my/requests/:id/review', async (req, res) => {
    const { role, id } = getIdentity(res);
    const brief = await store.getBriefForCaller(role, id, String(req.params.id));
    if (!brief) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    res.json({ review: await store.findReviewByBrief(brief.id) });
  });

  api.post('/my/requests/:id/review', only('creator'), express.json({ limit: '10kb' }), async (req, res) => {
    const brief = await store.getBriefForCaller('creator', getIdentity(res).id, String(req.params.id));
    if (!brief) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    const deliveries = await store.listDeliveries(brief.id);
    if (!deliveries.some((item) => item.status === 'approved')) {
      res.status(409).json({ error: 'You can leave a review once you approve the final video.' });
      return;
    }
    const rating: unknown = req.body?.rating;
    if (!isWholeNumber(rating, 1, 5)) {
      res.status(400).json({ error: 'Choose a rating from 1 to 5 stars.' });
      return;
    }
    const rawComment: unknown = req.body?.comment ?? '';
    if (typeof rawComment !== 'string' || rawComment.trim().length > 500) {
      res.status(400).json({ error: 'Keep your review under 500 characters.' });
      return;
    }
    const result = await store.addReview({
      briefId: brief.id,
      editorId: brief.editorId,
      rating,
      comment: rawComment.trim(),
    });
    if (result === 'already reviewed') {
      res.status(409).json({ error: 'You have already reviewed this project.' });
      return;
    }
    res.status(201).json(result);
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

  // Publicly visible verified reviews for an editor (creators can read any; editors their own).
  api.get('/editors/:id/reviews', async (req, res) => {
    const caller = getIdentity(res);
    if (caller.role === 'editor' && caller.id !== req.params.id) {
      res.status(403).json({ error: 'You can open only your own reviews.' });
      return;
    }
    const editor = await store.getEditor(req.params.id);
    if (!editor) {
      res.status(404).json({ error: 'Editor not found.' });
      return;
    }
    const reviews = await store.listReviewsByEditor(editor.id);
    const count = reviews.length;
    const averageRating =
      count > 0 ? Math.round((reviews.reduce((sum, item) => sum + item.rating, 0) / count) * 10) / 10 : null;
    res.json({ reviews, averageRating, count });
  });

  // --- Direct Creator ↔ Editor Chat (chat-first pitching, attachments & on-demand translation) ---
  async function resolveSenderName(role: 'creator' | 'editor', userId: string): Promise<string> {
    const authUser = await store.findUserById(userId);
    if (authUser?.name) return authUser.name;
    if (role === 'editor') {
      const editor = await store.getEditor(userId);
      if (editor?.name) return editor.name;
    }
    return role === 'creator' ? 'Creator' : 'Editor';
  }

  api.get('/my/chats', async (_req, res) => {
    const { role, id } = getIdentity(res);
    res.json(await store.listDirectThreads(role, id));
  });

  api.post('/my/chats', only('creator'), express.json({ limit: '5kb' }), async (req, res) => {
    const editorId = typeof req.body?.editorId === 'string' ? req.body.editorId.trim() : '';
    if (!editorId) {
      res.status(400).json({ error: 'Choose an editor to message.' });
      return;
    }
    const { id } = getIdentity(res);
    const creatorName = await resolveSenderName('creator', id);
    const thread = await store.getOrCreateDirectThread(id, creatorName, editorId);
    if (!thread) {
      res.status(404).json({ error: 'Editor not found.' });
      return;
    }
    res.status(201).json(thread);
  });

  api.get('/my/chats/:threadId/messages', async (req, res) => {
    const { role, id } = getIdentity(res);
    const threadId = String(req.params.threadId);
    const thread = await store.getDirectThread(role, id, threadId);
    const messages = await store.listDirectMessages(role, id, threadId);
    if (!thread || !messages) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    res.json({ thread, messages });
  });

  api.post('/my/chats/:threadId/messages', express.json({ limit: '10kb' }), async (req, res) => {
    const { role, id } = getIdentity(res);
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (text === '' || text.length > 1500) {
      res.status(400).json({ error: 'Message must be between 1 and 1,500 characters.' });
      return;
    }
    const senderName = await resolveSenderName(role, id);
    const saved = await store.addDirectMessage(role, id, String(req.params.threadId), {
      senderName,
      kind: 'text',
      text,
    });
    if (!saved) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    res.status(201).json(saved);
  });

  api.post(
    '/my/chats/:threadId/attachments',
    express.raw({ type: '*/*', limit: MAX_REEL_BYTES }),
    async (req, res) => {
      const { role, id } = getIdentity(res);
      const threadId = String(req.params.threadId);
      const thread = await store.getDirectThread(role, id, threadId);
      if (!thread) {
        res.status(404).json({ error: 'Conversation not found.' });
        return;
      }
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        res.status(400).json({ error: 'Choose a file to attach.' });
        return;
      }
      const mimeType = String(req.headers['content-type'] ?? 'application/octet-stream')
        .split(';')[0]
        .trim()
        .toLowerCase();
      if (!resolveChatExtension(mimeType)) {
        res.status(400).json({ error: 'Send an image, video, audio clip, PDF, or text file (up to 25 MB).' });
        return;
      }
      const rawName = typeof req.query.name === 'string' ? req.query.name.trim() : 'Attachment';
      const safeName = rawName.replace(/[/\\]/g, '').slice(0, 120) || 'Attachment';
      const attachmentId = randomUUID();
      const { filePath } = await saveChatAttachment(attachmentId, mimeType, new Uint8Array(req.body));
      const storedFileName = path.basename(filePath);
      const url = `/api/my/chats/${encodeURIComponent(threadId)}/attachments/${encodeURIComponent(storedFileName)}`;
      const senderName = await resolveSenderName(role, id);
      const saved = await store.addDirectMessage(role, id, threadId, {
        senderName,
        kind: 'attachment',
        text: safeName,
        attachment: { name: safeName, url, mimeType, size: req.body.length },
      });
      res.status(201).json(saved);
    },
  );

  // Authenticated private chat attachment download (checks thread ownership).
  api.get('/my/chats/:threadId/attachments/:fileName', async (req, res) => {
    const { role, id } = getIdentity(res);
    const threadId = String(req.params.threadId);
    const thread = await store.getDirectThread(role, id, threadId);
    if (!thread) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    const safeFileName = path.basename(String(req.params.fileName));
    const filePath = path.join(CHAT_UPLOAD_DIR, safeFileName);
    if (!existsSync(filePath)) {
      res.status(404).json({ error: 'Attachment not found.' });
      return;
    }
    if (req.query.download === '1') {
      const requested = typeof req.query.name === 'string' ? req.query.name.trim() : safeFileName;
      const downloadName = requested.replace(/["/\\\r\n]/g, '').slice(0, 120) || safeFileName;
      res.set('Content-Disposition', `attachment; filename="${downloadName}"`);
    }
    res.sendFile(filePath);
  });

  // AI layer inside chat: turns raw voice or typed thoughts (in any language) into an editable English brief.
  api.post(
    '/my/chats/:threadId/pitch/draft',
    only('creator'),
    limitDescribe,
    express.json({ limit: '20kb' }),
    express.raw({ type: 'audio/wav', limit: MAX_WAV_BYTES }),
    async (req, res) => {
      const { id } = getIdentity(res);
      const thread = await store.getDirectThread('creator', id, String(req.params.threadId));
      if (!thread) {
        res.status(404).json({ error: 'Conversation not found.' });
        return;
      }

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
          res.status(422).json({ error: 'We could not hear a voice. Please try again, or type your pitch.' });
          return;
        }
        source = { audio: req.body };
      } else {
        const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
        if (text === '') {
          res.status(400).json({ error: 'Type or speak your video idea first.' });
          return;
        }
        if (text.length > MAX_TRANSCRIPT) {
          res.status(400).json({ error: `Please keep your idea under ${MAX_TRANSCRIPT} characters.` });
          return;
        }
        source = { text };
      }

      try {
        const described = await describe(source);
        if (!described) {
          res.status(422).json({ error: 'We could not hear any words in this recording.' });
          return;
        }
        const briefDraft = await draft(described.details);
        res.json({ details: described.details, draft: briefDraft });
      } catch (error) {
        logServerError('chat_pitch_draft_failed', error);
        res.status(503).json({ error: 'Our helper is busy and could not structure your pitch right now. Please try again.' });
      }
    },
  );

  // Sends the creator's verified English brief as a structured Pitch Card right inside the chat.
  api.post('/my/chats/:threadId/pitch/send', only('creator'), express.json({ limit: '50kb' }), async (req, res) => {
    const { id: creatorId } = getIdentity(res);
    const threadId = String(req.params.threadId);
    const thread = await store.getDirectThread('creator', creatorId, threadId);
    if (!thread) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    const editor = await store.getEditor(thread.editorId);
    if (!editor) {
      res.status(404).json({ error: 'Editor not found.' });
      return;
    }
    if (!editor.available) {
      res.status(409).json({ error: 'This editor is currently not taking new work.' });
      return;
    }

    const { offerPrice, revisions, paymentMethod } = req.body ?? {};
    if (!Number.isInteger(offerPrice) || offerPrice < 1 || offerPrice > MAX_OFFER) {
      res.status(400).json({ error: 'Enter your offer in whole rupees.' });
      return;
    }
    if (!Number.isInteger(revisions) || revisions < 0 || revisions > MAX_REVISIONS) {
      res.status(400).json({ error: `Enter a number of revisions from 0 to ${MAX_REVISIONS}.` });
      return;
    }

    let content: BriefContent;
    try {
      content = checkContent(req.body?.content);
    } catch (error) {
      res.status(400).json({ error: (error as Error).message });
      return;
    }

    const rawDetails = req.body?.details ?? {
      transcript: content.goal,
      language: 'English',
      niche: null,
      styles: null,
      pacing: null,
      length: null,
      platform: null,
      deadline: null,
      languages: null,
    };
    let checkedDetails;
    try {
      checkedDetails = checkJobDetails(rawDetails);
    } catch {
      checkedDetails = {
        transcript: content.goal,
        language: 'English',
        niche: null,
        styles: null,
        pacing: null,
        length: null,
        platform: null,
        deadline: null,
        languages: null,
      };
    }

    const job = await store.addJob(creatorId, { ...checkedDetails, isOpen: false, budget: offerPrice });
    const method: PaymentMethod = paymentMethod === 'upi' ? 'upi' : 'wallet';
    const { brief } = await store.addBrief({
      jobId: job.id,
      editorId: editor.id,
      editorName: editor.name,
      content,
      offerPrice,
      revisions,
      translation: null,
      translationStatus: 'not needed',
      paymentMethod: method,
      paymentStatus: 'unpaid',
      upiReference: null,
      editorUpiId: editor.upiId ?? null,
    });

    const senderName = await resolveSenderName('creator', creatorId);
    const saved = await store.addDirectMessage('creator', creatorId, threadId, {
      senderName,
      kind: 'pitch',
      text: content.goal,
      briefId: brief.id,
    });
    res.status(201).json(saved);
  });

  // Receiver-side on-demand translation for any chat message or structured pitch card.
  api.post('/my/translate-text', limitTranslate, express.json({ limit: '10kb' }), async (req, res) => {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const language = typeof req.body?.language === 'string' ? req.body.language.trim() : '';
    if (!text || text.length > 2000 || !language || language.length > 40) {
      res.status(400).json({ error: 'Provide the message and target language.' });
      return;
    }
    try {
      const translated = await translateText(text, language);
      res.json({ text: translated, language });
    } catch {
      res.status(503).json({ error: `Could not translate into ${language} right now.` });
    }
  });

  api.post('/my/translate-brief', limitTranslate, express.json({ limit: '30kb' }), async (req, res) => {
    const language = typeof req.body?.language === 'string' ? req.body.language.trim() : '';
    if (!language || language.length > 40) {
      res.status(400).json({ error: 'Choose a target language.' });
      return;
    }
    let content: BriefContent;
    try {
      content = checkContent(req.body?.content);
    } catch (error) {
      res.status(400).json({ error: (error as Error).message });
      return;
    }
    const translated = await translate(content, language);
    if (!translated) {
      res.status(503).json({ error: `Could not translate this pitch into ${language} right now.` });
      return;
    }
    res.json(translated);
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
    logServerError('unhandled_api_error', error);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  };
  api.use(onError);

  return api;
}
