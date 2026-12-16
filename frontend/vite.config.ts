import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// The build lands in backend/app/static/dist with fixed names so the Jinja template can reference /static/dist/app.js without a manifest.
export default defineConfig(({ command }) => ({
  plugins: [react()],
  // Lazy chunks (three.js) are fetched from where FastAPI serves the bundle.
  base: command === 'build' ? '/static/dist/' : '/',
  build: {
    outDir: '../backend/app/static/dist',
    // Keep the last entry and its hashed chunks available while FastAPI is serving the shop.
    emptyOutDir: false,
    // three.js is ~540 kB minified but loads lazily, only for the curtain and the home-page rail.
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      input: 'src/main.tsx',
      output: { entryFileNames: 'app.js', chunkFileNames: 'chunk-[hash].js', assetFileNames: 'app[extname]' },
    },
  },
  // npm run dev: Vite serves the UI, FastAPI (uvicorn on :8010) serves API, images and the shared CSS.
  server: { proxy: { '/api': 'http://127.0.0.1:8010', '/static': 'http://127.0.0.1:8010' } },
  test: { environment: 'jsdom', globals: true, setupFiles: ['./src/test/setup.ts'] },
}));
