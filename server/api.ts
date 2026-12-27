import { Router, type ErrorRequestHandler } from 'express';
import { getIdentity, identify, only } from './roles.ts';
import type { Store } from './store.ts';

// All /api routes. The store is passed in, so tests can use their own data.
export function createApi(store: Store): Router {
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

  api.get('/feed', only('creator'), async (_req, res) => {
    res.json(await store.listReels());
  });

  api.get('/my/reels', only('editor'), async (_req, res) => {
    res.json(await store.listReelsByEditor(getIdentity(res).id));
  });

  api.get('/my/jobs', only('creator'), async (_req, res) => {
    res.json(await store.listJobsByCreator(getIdentity(res).id));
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
    console.error(error);
    if (res.headersSent) return next(error);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  };
  api.use(onError);

  return api;
}
