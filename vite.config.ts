import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig(({ mode }) => ({
  base: process.env.VITE_BASE ?? '/',
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    sourcemap: mode !== 'production',
    target: 'es2022',
  },
  optimizeDeps: {
    // The entry scanner does not follow lazy (dynamic) imports. Without this
    // list, a dep first discovered in a lazy chunk mid-session forces a
    // re-optimization under a new browser hash — modules already loaded in
    // the browser keep the old copy, producing two React instances and the
    // "Cannot read properties of null (reading 'useContext')" crash.
    include: [
      'react',
      'react-dom',
      'react/jsx-runtime',
      'react-router-dom',
      'dexie',
      'dexie-react-hooks',
      'zod',
      'lucide-react',
    ],
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    watch: { usePolling: true, interval: 500 },
  },
}));
