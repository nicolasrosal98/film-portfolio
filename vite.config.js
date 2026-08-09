import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base so a built `dist/` works from any subpath (GitHub Pages, S3, etc.)
  base: './',
  server: {
    host: true,
    port: 5173,
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    assetsInlineLimit: 0,
  },
});
