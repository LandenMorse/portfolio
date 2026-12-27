import { defineConfig } from 'vite';
import { textVersion } from './src/render-content.js';

export default defineConfig({
  base: './', // works at any path, including GitHub Pages project sites
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  plugins: [{
    name: 'bake-text-version',
    transformIndexHtml: (html) => html.replace('<!--text-version-->', textVersion()),
  }],
});
