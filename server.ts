import { existsSync } from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createApi } from './server/api.ts';
import { createFileStore, DEFAULT_LOCAL_DB } from './server/fileStore.ts';
import { loadSampleData } from './server/samples.ts';
import { UPLOAD_DIR } from './server/uploads.ts';

// Load .env when it exists. On Cloud Run the values come from the service.
if (existsSync('.env')) process.loadEnvFile('.env');

const port = Number(process.env.PORT) || 3000;
const app = express();
app.disable('x-powered-by');
// Basic security headers that remain compatible with AI Studio iframe previews.
app.use((_req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const sampleData = await loadSampleData();
const storageMode = process.env.USE_FIRESTORE === 'true' ? 'firestore' : 'file';
const store =
  storageMode === 'firestore'
    ? await (await import('./server/firestoreStore.ts')).createFirestoreStore(sampleData)
    : await createFileStore(DEFAULT_LOCAL_DB, sampleData);

app.use('/api', createApi(store, {}, { storageMode }));
app.use('/uploads/reels', express.static(UPLOAD_DIR));

if (process.env.NODE_ENV === 'production') {
  // Production: serve the built frontend from dist, with SPA fallback for non-file routes.
  const dist = path.join(import.meta.dirname, 'dist');
  const indexFile = path.join(dist, 'index.html');
  app.use(express.static(dist));
  app.use((req, res, next) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || path.extname(req.path)) return next();
    if (existsSync(indexFile)) res.sendFile(indexFile);
    else res.status(503).send('The frontend is not built. Run "npm run build" first.');
  });
} else {
  // Development: Vite serves the frontend. It is loaded only here.
  const { createServer } = await import('vite');
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' });
  app.use(vite.middlewares);
}

const server = app.listen(port, '0.0.0.0', () => {
  console.log(`EditSetu is running on http://localhost:${port}`);
});

// Finish in-flight requests cleanly when Cloud Run stops an instance.
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
