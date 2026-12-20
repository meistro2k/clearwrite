import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const src = resolve(rootDir, 'node_modules/harper.js/dist/harper_wasm_bg.wasm');
const dest = resolve(rootDir, 'public/harper_wasm_bg.wasm');

if (!existsSync(src)) {
  console.warn('[sync-wasm] harper.js WASM binary not found yet; skipping.');
  process.exit(0);
}

mkdirSync(dirname(dest), { recursive: true });
copyFileSync(src, dest);
console.log('[sync-wasm] Synced harper_wasm_bg.wasm -> public/harper_wasm_bg.wasm');
