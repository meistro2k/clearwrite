import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const distDir = resolve(rootDir, 'dist');
const releaseDir = resolve(rootDir, 'release');

if (!existsSync(distDir)) {
  console.error('dist/ not found. Run `npm run build` first.');
  process.exit(1);
}

const pkg = JSON.parse(readFileSync(resolve(rootDir, 'package.json'), 'utf8'));
const distManifest = JSON.parse(readFileSync(resolve(distDir, 'manifest.json'), 'utf8'));
const expectedChromeVersion = pkg.version.split('-')[0];

if (distManifest.version !== expectedChromeVersion) {
  console.error(
    `dist/manifest.json version (${distManifest.version}) does not match package.json (${pkg.version})`
  );
  process.exit(1);
}

if (existsSync(releaseDir)) {
  rmSync(releaseDir, { recursive: true, force: true });
}
mkdirSync(releaseDir, { recursive: true });

const files = {};
function walk(dir) {
  for (const entry of readdirSync(dir).sort()) {
    const fullPath = resolve(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      walk(fullPath);
    } else {
      const rel = relative(distDir, fullPath).replace(/\\/g, '/');
      files[`clearwrite-v${pkg.version}/${rel}`] = new Uint8Array(readFileSync(fullPath));
    }
  }
}
walk(distDir);

const zipBytes = zipSync(files, { level: 9 });
const zipName = `clearwrite-v${pkg.version}-chrome.zip`;
const zipPath = resolve(releaseDir, zipName);
writeFileSync(zipPath, zipBytes);

const sha256 = createHash('sha256').update(zipBytes).digest('hex');
const sumsPath = resolve(releaseDir, 'SHA256SUMS.txt');
writeFileSync(sumsPath, `${sha256}  ${zipName}\n`, 'utf8');

const sizeMb = (zipBytes.byteLength / (1024 * 1024)).toFixed(2);
console.log(`[package-release] Created release/${zipName} (${sizeMb} MB)`);
console.log(`[package-release] SHA-256: ${sha256}`);
