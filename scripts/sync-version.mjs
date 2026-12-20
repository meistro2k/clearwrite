import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const pkgPath = resolve(rootDir, 'package.json');
const manifestPath = resolve(rootDir, 'public/manifest.json');

const mode = process.argv.includes('--write') ? 'write' : 'check';
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
if (!SEMVER_RE.test(pkg.version)) {
  console.error(`Invalid SemVer version in package.json: "${pkg.version}"`);
  process.exit(1);
}

// Chrome manifest version must be numeric dot-separated (strip prerelease suffix if any)
const chromeVersion = pkg.version.split('-')[0];

if (mode === 'write') {
  manifest.version = chromeVersion;
  if (pkg.version.includes('-')) {
    manifest.version_name = pkg.version;
  } else {
    delete manifest.version_name;
  }
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(`[sync-version] Synced public/manifest.json -> ${pkg.version}`);
  process.exit(0);
}

if (manifest.version !== chromeVersion) {
  console.error(
    `Version mismatch: package.json=${pkg.version} (chrome=${chromeVersion}) vs public/manifest.json=${manifest.version}`
  );
  process.exit(1);
}

const tag = process.env.RELEASE_TAG;
if (tag && tag !== `v${pkg.version}`) {
  console.error(
    `Release tag mismatch: tag=${tag} does not match package.json version v${pkg.version}`
  );
  process.exit(1);
}

console.log(`[sync-version] Version parity OK: v${pkg.version}`);
