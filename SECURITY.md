# Security & Privacy Policy

## Privacy Architecture

- **100% local by default**: Real-time spelling and grammar checks run completely offline inside your browser using Harper WebAssembly (`harper.js`). No text leaves your device during normal typing.
- **No telemetry or analytics**: ClearWrite collects zero usage analytics, crash reports, or tracking identifiers.
- **Optional BYOK AI**: External network calls occur only if you explicitly configure a Bring-Your-Own-Key provider (OpenAI, Google Gemini, Anthropic, or a custom endpoint such as local Ollama) and click **AI** or **AI Rewrite**. API keys are stored solely in Chrome's local extension storage (`chrome.storage.local`).
- **Least-privilege host permissions**: `manifest.json` only pre-grants `api.openai.com`, `generativelanguage.googleapis.com`, `api.anthropic.com`, `localhost`, and `127.0.0.1`. Custom OpenAI-compatible hosts use `optional_host_permissions` and Chrome prompts for access to that single origin only when configured in Settings.
- **Anthropic direct-browser header**: `src/shared/llm.ts` includes `anthropic-dangerous-direct-browser-access: true` because Anthropic requires it on requests carrying a `chrome-extension://` `Origin` header. ClearWrite has no backend proxy and never embeds a developer API key—only the user's own BYOK key is sent from the isolated background service worker.
- **Sensitive field exclusions**: Password fields, credit-card/OTP inputs (`autocomplete="cc-*"`, `one-time-code`), `email`/`search`/`url`/`tel`/`number` fields, readonly/disabled controls, and code editors (Monaco, CodeMirror, Ace, `<pre>`/`<code>`) are skipped automatically.

## Reporting a Vulnerability

If you discover a security issue (for example, an unintended host-page DOM leak, XSS inside extension pages, or a sensitive field bypass):

1. Please **do not** open a public GitHub issue with exploit details.
2. Use GitHub's **Security → Report a vulnerability** (Private Vulnerability Reporting) on this repository if enabled, or contact the maintainer directly via GitHub.
3. Include clear reproduction steps, affected browser/extension version, and potential impact. We aim to acknowledge reports within 72 hours.
