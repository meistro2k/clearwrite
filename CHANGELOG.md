# Changelog

All notable changes to ClearWrite will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed
- Tightened `manifest.json` `host_permissions` to explicit AI API origins (`api.openai.com`, `generativelanguage.googleapis.com`, `api.anthropic.com`, `localhost`, `127.0.0.1`) and moved broad wildcard access to `optional_host_permissions`, requested per origin from Settings when configuring a custom endpoint.
- Documented why Anthropic's `anthropic-dangerous-direct-browser-access` header is required for MV3 service-worker BYOK calls in `src/shared/llm.ts`, Settings, and `SECURITY.md`.

## [1.0.0] - 2026-12-20

### Added
- Local grammar, spelling, clarity, and style checking powered by **Harper WASM** (`harper.js`) running in a shared Chrome Manifest V3 background service worker.
- Zero-mutation **Shadow DOM** overlay rendering color-coded underlines (Red correctness, Blue clarity, Purple style/punctuation) across `<input type="text">`, `<textarea>`, and `contenteditable` editors.
- Minimal inline hover card with one-click replacements, **Dismiss**, and **+ Dictionary** actions, preserving framework state and native `Ctrl+Z` / `Cmd+Z` undo.
- Optional **BYOK AI Rewrite** supporting OpenAI, Google Gemini, Anthropic Claude, and custom OpenAI-compatible endpoints (Ollama, OpenRouter, Groq), hidden from the inline UI unless configured.
- Safety exclusions for passwords, credit-card/OTP fields, `email`/`search`/`url`/`tel`/`number`, readonly/disabled fields, and code editors (Monaco, CodeMirror, Ace, `<code>`/`<pre>`).
- Reversible native browser spellcheck suppression (`spellcheck="false"`) while ClearWrite is active.
- Toolbar popup with global toggle, per-domain toggle, and active issue counters, plus an Options page for dialect, BYOK LLM settings, personal dictionary, and disabled domains.
- Automated SemVer release packaging, CI verification, and static documentation website for GitHub Pages.

[Unreleased]: https://github.com/meistro2k/clearwrite/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/meistro2k/clearwrite/releases/tag/v1.0.0
