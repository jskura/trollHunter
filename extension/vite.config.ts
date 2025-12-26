import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { crx } from '@crxjs/vite-plugin';
import { resolve } from 'path';
import { copyFileSync, mkdirSync, existsSync } from 'fs';
import manifest from './manifest.json';

/**
 * Custom plugin to copy content script CSS to dist.
 * The crx plugin doesn't handle CSS in content_scripts properly,
 * so we need to copy it manually after build.
 */
function copyContentStyles(): Plugin {
  return {
    name: 'copy-content-styles',
    closeBundle() {
      const srcPath = resolve(__dirname, 'src/content/styles.css');
      const destDir = resolve(__dirname, 'dist/src/content');
      const destPath = resolve(destDir, 'styles.css');

      // Create directory if it doesn't exist
      if (!existsSync(destDir)) {
        mkdirSync(destDir, { recursive: true });
      }

      // Copy the CSS file
      if (existsSync(srcPath)) {
        copyFileSync(srcPath, destPath);
        console.log('✓ Copied content styles to dist/src/content/styles.css');
      }
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    crx({ manifest }),
    copyContentStyles(),
  ],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  build: {
    rollupOptions: {
      input: {
        popup: resolve(__dirname, 'src/popup/index.html'),
      },
    },
  },
});
