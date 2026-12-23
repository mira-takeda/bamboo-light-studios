import { defineConfig } from 'vite';
// Relative paths, so the same build works at the domain root, in a subfolder, or on a USB drive behind any web server.
export default defineConfig({ base: './', build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 } });
