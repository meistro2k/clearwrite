import { HarperEngine } from '../src/background/harper-engine';
import type { ClearWriteBridge } from '../src/content/bridge';
import { mountClearWrite } from '../src/content/controller';
import { DEFAULT_SETTINGS, type ExtensionSettings } from '../src/shared/types';

const engine = new HarperEngine({ wasmUrl: '/harper_wasm_bg.wasm', dialect: 'American' });

let playgroundSettings: ExtensionSettings = {
  ...DEFAULT_SETTINGS,
  llm: {
    ...DEFAULT_SETTINGS.llm,
    provider: 'none',
  },
};

const listeners = new Set<(s: ExtensionSettings) => void>();

const statusEl = document.getElementById('cw-engine-state');
const redEl = document.getElementById('cw-count-red');
const blueEl = document.getElementById('cw-count-blue');
const purpleEl = document.getElementById('cw-count-purple');

const directBridge: ClearWriteBridge = {
  async lintText(text, language = 'plaintext') {
    const lints = await engine.lint(text, language);
    if (statusEl) statusEl.textContent = 'Harper WASM · Ready';
    return lints;
  },
  async ignoreLint(contextHash) {
    const exported = await engine.ignoreLintByHash(contextHash);
    playgroundSettings = { ...playgroundSettings, ignoredLintsJson: exported };
  },
  async addToDictionary(word) {
    await engine.addWord(word);
    playgroundSettings = {
      ...playgroundSettings,
      personalDictionary: Array.from(
        new Set([...playgroundSettings.personalDictionary, word.trim()])
      ),
    };
    listeners.forEach((fn) => fn(playgroundSettings));
    return playgroundSettings;
  },
  async aiRewrite() {
    throw new Error(
      'Demo playground has no live API key configured. Load the built dist/ extension in Chrome and open Options to add your OpenAI, Gemini, Anthropic, or Ollama key.'
    );
  },
  async getSettings() {
    return playgroundSettings;
  },
  async reportTabIssues(summary) {
    if (redEl) redEl.textContent = `${summary.correctness} Correctness`;
    if (blueEl) blueEl.textContent = `${summary.clarity} Clarity`;
    if (purpleEl) purpleEl.textContent = `${summary.style} Style`;
  },
  openOptionsPage() {
    window.open('/options.html', '_blank');
  },
  onSettingsChanged(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

const controller = mountClearWrite(directBridge);

engine
  .ensureReady()
  .then(() => {
    if (statusEl) statusEl.textContent = 'Harper WASM · Ready (<10ms local)';
    const defaultEditor = document.getElementById('demo-textarea');
    if (defaultEditor) {
      defaultEditor.focus();
      controller.attachFieldForPreview(defaultEditor);
    }
  })
  .catch((err) => {
    if (statusEl) {
      statusEl.textContent = `Harper load error: ${String(err)}`;
    }
  });
