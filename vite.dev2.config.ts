// A second dev server (port 5174) with its own cache, so UI work never reloads the Nano test page on 5173.
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  cacheDir: 'node_modules/.vite-ui',
  server: { port: 5174, host: '127.0.0.1', strictPort: true },
});
