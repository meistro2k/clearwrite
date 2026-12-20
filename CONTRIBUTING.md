# Contributing to ClearWrite

Thanks for taking the time to contribute. ClearWrite is designed to stay fast, minimal, and privacy-first.

## Local Development

### Prerequisites
- Node.js 22+ and npm 10+
- Google Chrome or any Chromium-based browser

### Setup

```bash
git clone https://github.com/meistro2k/clearwrite.git
cd clearwrite
npm install
```

`npm install` automatically copies the Harper WASM binary from `node_modules/harper.js` into `public/` for local playground development.

### Useful Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the interactive local playground at `http://localhost:4173` (plus `/popup.html` and `/options.html` previews) |
| `npm run typecheck` | Runs strict TypeScript checks (`tsc --noEmit`) |
| `npm test` | Runs Vitest unit tests and real Harper WASM integration tests |
| `npm run build` | Builds the Manifest V3 Chrome extension into `dist/` |
| `npm run package` | Builds and creates a versioned ZIP + `SHA256SUMS.txt` inside `release/` |

### Loading in Chrome

1. Run `npm run build`.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select `dist/`.
4. After making changes, run `npm run build`, click the **Reload** icon on ClearWrite in `chrome://extensions`, and refresh your test tab.

## Pull Request Guidelines

- Branch off `main` (never push directly to `main`).
- Use clear, scoped commits following [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`).
- Ensure `npm run typecheck`, `npm test`, and `npm run build` all pass locally.
- Add or update unit tests in `tests/` for any engine, field-detection, text-model, or UI behavior changes.
- Update `CHANGELOG.md` under `## [Unreleased]` for user-visible changes.

## Release Process (SemVer)

ClearWrite follows [Semantic Versioning](https://semver.org/):

1. Update `CHANGELOG.md` moving `[Unreleased]` entries under the new version heading.
2. Run `npm version patch` (or `minor` / `major`). This automatically syncs `public/manifest.json` with `package.json`, creates the release commit, and tags `vX.Y.Z`.
3. Open a PR to merge the version bump commit into `main`, then push the `vX.Y.Z` tag once merged:
   ```bash
   git push origin vX.Y.Z
   ```
4. GitHub Actions (`release.yml`) verifies version parity, runs typecheck & tests, builds `clearwrite-vX.Y.Z-chrome.zip` + `SHA256SUMS.txt`, and publishes the GitHub Release automatically.
