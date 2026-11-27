import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: { main: 'index.html', g1: 'g1.html', eval: 'eval.html' },
    },
  },
  test: { environment: 'node' },
});
