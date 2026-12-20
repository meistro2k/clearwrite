# Security & Privacy Policy

## Privacy Architecture

- **100% local by default**: Real-time spelling and grammar checks run completely offline inside your browser using Harper WebAssembly (`harper.js`). No text leaves your device during normal typing.
- **No telemetry or analytics**: ClearWrite collects zero usage analytics, crash reports, or tracking identifiers.
- **Optional BYOK AI**: External network calls occur only if you explicitly configure a Bring-Your-Own-Key provider (OpenAI, Google Gemini, Anthropic, or a custom endpoint such as local Ollama) and click **AI** or **AI Rewrite**. API keys are stored solely in Chrome's local extension storage (`chrome.storage.local`).
- **Sensitive field exclusions**: Password fields, credit-card/OTP inputs (`autocomplete="cc-*"`, `one-time-code`), `email`/`search`/`url`/`tel`/`number` fields, readonly/disabled controls, and code editors (Monaco, CodeMirror, Ace, `<pre>`/`<code>`) are skipped automatically.

## Reporting a Vulnerability

If you discover a security issue (for example, an unintended host-page DOM leak, XSS inside extension pages, or a sensitive field bypass):

1. Please **do not** open a public GitHub issue with exploit details.
2. Use GitHub's **Security → Report a vulnerability** (Private Vulnerability Reporting) on this repository if enabled, or contact the maintainer directly via GitHub.
3. Include clear reproduction steps, affected browser/extension version, and potential impact. We aim to acknowledge reports within 72 hours.
