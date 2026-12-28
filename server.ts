import { existsSync } from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createApi } from './server/api.ts';
import { loadSampleData } from './server/samples.ts';
import { createMemoryStore } from './server/store.ts';

// Load .env when it exists. On Cloud Run the values come from the service.
if (existsSync('.env')) process.loadEnvFile('.env');

const port = Number(process.env.PORT) || 3000;
const app = express();
app.disable('x-powered-by');

app.use('/api', createApi(createMemoryStore(await loadSampleData())));

if (process.env.NODE_ENV === 'production') {
  // Production: serve the built frontend from dist.
  const dist = path.join(import.meta.dirname, 'dist');
  app.use(express.static(dist));
  app.get('/', (_req, res) => {
    res.status(503).send('The frontend is not built. Run "npm run build" first.');
  });
} else {
  // Development: Vite serves the frontend. It is loaded only here.
  const { createServer } = await import('vite');
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' });
  app.use(vite.middlewares);
}

app.listen(port, '0.0.0.0', () => {
  console.log(`EditSetu is running on http://localhost:${port}`);
});
