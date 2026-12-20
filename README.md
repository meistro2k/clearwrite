# ClearWrite

[![CI](https://github.com/meistro2k/clearwrite/actions/workflows/ci.yml/badge.svg)](https://github.com/meistro2k/clearwrite/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/meistro2k/clearwrite?display_name=tag)](https://github.com/meistro2k/clearwrite/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-0F766E.svg)](LICENSE)
[![Chrome MV3](https://img.shields.io/badge/Chrome-Manifest%20V3-475569.svg)](public/manifest.json)

A fast, minimal, privacy-first Chrome extension for inline grammar and spelling checks.

ClearWrite runs [**Harper**](https://writewithharper.com) (compiled to WebAssembly) locally inside Chrome's Manifest V3 background service worker. Your keystrokes never leave your browser during normal typing. If you want sentence-level tone or clarity rewrites, you can optionally connect your own API key (OpenAI, Google Gemini, Anthropic, or a local Ollama / OpenAI-compatible server)—otherwise, AI controls stay completely hidden.

**[Website](https://meistro2k.github.io/clearwrite/)** · **[Download Latest Release](https://github.com/meistro2k/clearwrite/releases/latest)** · **[Changelog](CHANGELOG.md)** · **[Contributing](CONTRIBUTING.md)**

---

## Screenshots

### Minimal inline underlines & hover fix card
Color-coded underlines (**Red** correctness, **Blue** clarity, **Purple** style) rendered inside an isolated Shadow DOM overlay. Hovering shows only the replacement choices plus `Dismiss` and `+ Dictionary`—no bulky headers, strikeout banners, or filler text.

![ClearWrite inline underlines and minimal hover card](docs/screenshots/inline-hover.png)

### Toolbar popup & settings
Per-site enable/disable toggles, live issue counters, dialect selection, personal dictionary, and optional BYOK AI configuration.

<table>
  <tr>
    <td valign="top" width="38%">
      <img src="docs/screenshots/popup.png" alt="ClearWrite toolbar popup" width="320" />
    </td>
    <td valign="top" width="62%">
      <img src="docs/screenshots/options.png" alt="ClearWrite settings page" />
    </td>
  </tr>
</table>

---

## Install (Prebuilt Release)

1. Download **`clearwrite-vX.Y.Z-chrome.zip`** from the [**Latest Release**](https://github.com/meistro2k/clearwrite/releases/latest) (optionally verify with `SHA256SUMS.txt`).
2. Unzip the archive on your computer.
3. Open `chrome://extensions` in Chrome (or Brave, Arc, Edge) and enable **Developer mode**.
4. Click **Load unpacked** and select the extracted folder.
5. Refresh any open tabs (Gmail, GitHub, Reddit, LinkedIn, X) and start typing.

---

## How It Works

```text
Webpage (<textarea>, <input>, contenteditable)
  ├── Field Detector & Safety Guard
  │     └── Skips passwords, cc-*, OTP boxes, email/search, Monaco, CodeMirror, Ace
  ├── Text Metrics Engine (zero host-DOM mutation)
  │     ├── Single-pass off-screen mirror <div> for <input> & <textarea>
  │     └── TreeWalker + Range.getClientRects() for contenteditable
  └── React Shadow DOM Overlay (pointer-events: none underlines + compact hover card)
          │
          │ chrome.runtime.sendMessage (debounced, sequence-guarded)
          ▼
MV3 Background Service Worker (single shared instance across all tabs)
  ├── HarperEngine (harper.js WASM, <10ms local linting, bypasses host-page CSP)
  └── Optional BYOK LLM Router (OpenAI / Gemini / Anthropic / Ollama, bypasses CORS)
```

### Engineering Highlights
- **Zero host-DOM mutation**: Never wraps webpage text in `<span>` tags, preventing breakage in React, Lexical, ProseMirror, Gmail, and Reddit editors.
- **Native undo preserved**: Fixes apply through `execCommand('insertText')` with native value-setter + `InputEvent` fallbacks so `Ctrl+Z` / `Cmd+Z` keeps working.
- **Reversible native spellcheck suppression**: Sets `spellcheck="false"` while active to eliminate duplicate red squigglies, and restores the original attribute when disabled.
- **No AI clutter by default**: The inline `✦ AI` button and selection rewrite pill only appear if you configure a BYOK provider in Settings.

---

## Development

```bash
git clone https://github.com/meistro2k/clearwrite.git
cd clearwrite
npm install
```

| Command | Description |
| --- | --- |
| `npm run dev` | Interactive playground (`http://localhost:4173`) plus `/popup.html` and `/options.html` previews |
| `npm run typecheck` | Run TypeScript strict checks (`tsc --noEmit`) |
| `npm test` | Run Vitest unit & real Harper WASM integration tests |
| `npm run build` | Build the Manifest V3 extension into `dist/` |
| `npm run package` | Build and package `release/clearwrite-vX.Y.Z-chrome.zip` + `SHA256SUMS.txt` |

## Versioning & Releases

ClearWrite follows [Semantic Versioning](https://semver.org/) and [Keep a Changelog](https://keepachangelog.com/en/1.1.0/):

- Every pull request to `main` is validated by [`.github/workflows/ci.yml`](.github/workflows/ci.yml) (typecheck, Vitest + real Harper WASM suite, MV3 build, and manifest version parity check).
- Pushing a SemVer tag (`vX.Y.Z`) runs [`.github/workflows/release.yml`](.github/workflows/release.yml), which verifies tag/package/manifest parity, builds the extension, computes SHA-256 checksums, and publishes a GitHub Release with the ready-to-load ZIP archive.
- Changes to `site/` on `main` automatically deploy to GitHub Pages via [`.github/workflows/pages.yml`](.github/workflows/pages.yml).

## License

[MIT](LICENSE)
