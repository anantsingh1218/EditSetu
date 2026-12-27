import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // AI Studio previews the app on a run.app address.
    allowedHosts: ['.run.app'],
    // HMR updates the page as code changes. AI Studio can turn it off.
    hmr: process.env.DISABLE_HMR !== 'true',
  },
});
