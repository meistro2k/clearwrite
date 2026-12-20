import { build } from 'vite';
import react from '@vitejs/plugin-react';
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const distDir = resolve(rootDir, 'dist');
const wasmSrc = resolve(rootDir, 'node_modules/harper.js/dist/harper_wasm_bg.wasm');

async function buildExtension() {
  if (existsSync(distDir)) {
    rmSync(distDir, { recursive: true, force: true });
  }
  mkdirSync(distDir, { recursive: true });

  console.log('[1/4] Building popup and options pages...');
  await build({
    configFile: false,
    root: rootDir,
    base: './',
    plugins: [react()],
    publicDir: false,
    build: {
      outDir: distDir,
      emptyOutDir: false,
      sourcemap: false,
      rollupOptions: {
        input: {
          popup: resolve(rootDir, 'popup.html'),
          options: resolve(rootDir, 'options.html'),
        },
      },
    },
  });

  console.log('[2/4] Building MV3 background service worker...');
  await build({
    configFile: false,
    root: rootDir,
    publicDir: false,
    define: {
      'process.env.NODE_ENV': JSON.stringify('production'),
    },
    build: {
      outDir: distDir,
      emptyOutDir: false,
      sourcemap: false,
      lib: {
        entry: resolve(rootDir, 'src/background/service-worker.ts'),
        formats: ['es'],
        fileName: () => 'background.js',
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  console.log('[3/4] Building MV3 content script (IIFE)...');
  await build({
    configFile: false,
    root: rootDir,
    plugins: [react()],
    publicDir: false,
    define: {
      'process.env.NODE_ENV': JSON.stringify('production'),
    },
    build: {
      outDir: distDir,
      emptyOutDir: false,
      sourcemap: false,
      lib: {
        entry: resolve(rootDir, 'src/content/index.ts'),
        name: 'ClearWriteContent',
        formats: ['iife'],
        fileName: () => 'content.js',
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  console.log('[4/4] Copying manifest, icons, and Harper WASM binary...');
  cpSync(resolve(rootDir, 'public/manifest.json'), resolve(distDir, 'manifest.json'));
  cpSync(resolve(rootDir, 'public/icons'), resolve(distDir, 'icons'), { recursive: true });
  cpSync(wasmSrc, resolve(distDir, 'harper_wasm_bg.wasm'));

  console.log('ClearWrite extension build complete -> dist/');
}

buildExtension().catch((err) => {
  console.error('Build failed:', err);
  process.exit(1);
});
