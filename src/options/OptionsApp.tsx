import React, { useEffect, useState } from 'react';
import {
  DEFAULT_CUSTOM_BASE_URL,
  DEFAULT_LLM_MODELS,
  DEFAULT_SETTINGS,
  type DialectName,
  type ExtensionSettings,
  type LlmProviderId,
  type RewriteResult,
  type RuntimeMessage,
  type RuntimeResponse,
} from '../shared/types';

import { loadSettings, saveSettings } from '../shared/storage';
import { testLlmConnection } from '../shared/llm';
import { requestCustomEndpointPermission } from '../shared/permissions';

function hasChromeRuntime(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.runtime?.sendMessage);
}

async function sendMsg<T>(msg: RuntimeMessage): Promise<T> {
  if (!hasChromeRuntime()) {
    if (msg.type === 'GET_SETTINGS') return (await loadSettings()) as T;
    if (msg.type === 'UPDATE_SETTINGS') return (await saveSettings(msg.patch)) as T;
    if (msg.type === 'TEST_LLM_CONNECTION') return (await testLlmConnection(msg.config)) as T;
    return null as T;
  }
  const res = (await chrome.runtime.sendMessage(msg)) as RuntimeResponse<T>;
  if (!res?.ok) {
    throw new Error(res?.error || 'Request failed');
  }
  return res.data;
}

const DIALECTS: DialectName[] = [
  'American',
  'British',
  'Australian',
  'Canadian',
  'Indian',
];

export const OptionsApp: React.FC = () => {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [showKey, setShowKey] = useState(false);
  const [newWord, setNewWord] = useState('');
  const [newDomain, setNewDomain] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [testBanner, setTestBanner] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    void sendMsg<ExtensionSettings>({ type: 'GET_SETTINGS' }).then(setSettings);
  }, []);

  const flashToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2400);
  };

  const persistPatch = async (patch: Partial<ExtensionSettings>, label = 'Settings saved') => {
    const updated = await sendMsg<ExtensionSettings>({
      type: 'UPDATE_SETTINGS',
      patch,
    });
    setSettings(updated);
    flashToast(label);
  };

  const handleProviderChange = (provider: LlmProviderId) => {
    const nextModel =
      provider === 'none' ? settings.llm.model : DEFAULT_LLM_MODELS[provider];
    const nextBaseUrl =
      provider === 'custom'
        ? settings.llm.baseUrl || DEFAULT_CUSTOM_BASE_URL
        : settings.llm.baseUrl;
    setSettings((prev) => ({
      ...prev,
      llm: { ...prev.llm, provider, model: nextModel, baseUrl: nextBaseUrl },
    }));
    setTestBanner(null);
  };

  const handleSaveLlm = async (e: React.FormEvent) => {
    e.preventDefault();
    setTestBanner(null);
    if (settings.llm.provider === 'custom') {
      const perm = await requestCustomEndpointPermission(settings.llm.baseUrl);
      if (!perm.granted) {
        setTestBanner({ ok: false, text: perm.error ?? 'Host permission required.' });
        return;
      }
    }
    await persistPatch({ llm: settings.llm }, 'AI provider settings saved');
  };

  const handleTestLlm = async () => {
    setTesting(true);
    setTestBanner(null);
    try {
      if (settings.llm.provider === 'custom') {
        const perm = await requestCustomEndpointPermission(settings.llm.baseUrl);
        if (!perm.granted) {
          setTestBanner({ ok: false, text: perm.error ?? 'Host permission required.' });
          return;
        }
      }
      const res = await sendMsg<RewriteResult>({
        type: 'TEST_LLM_CONNECTION',
        config: settings.llm,
      });
      setTestBanner({
        ok: true,
        text: `Connected to ${res.provider} (${res.model}). Sample fix: "${res.rewrittenText}"`,
      });
    } catch (err) {
      setTestBanner({
        ok: false,
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setTesting(false);
    }
  };

  const handleAddWord = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newWord.trim();
    if (!clean) return;
    const next = Array.from(new Set([...settings.personalDictionary, clean]));
    await persistPatch({ personalDictionary: next }, `Added "${clean}" to dictionary`);
    setNewWord('');
  };

  const handleRemoveWord = async (word: string) => {
    const next = settings.personalDictionary.filter((w) => w !== word);
    await persistPatch({ personalDictionary: next }, `Removed "${word}"`);
  };

  const handleAddDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newDomain.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
    if (!clean) return;
    const next = Array.from(new Set([...settings.disabledDomains, clean]));
    await persistPatch({ disabledDomains: next }, `Disabled on ${clean}`);
    setNewDomain('');
  };

  const handleRemoveDomain = async (domain: string) => {
    const next = settings.disabledDomains.filter((d) => d !== domain);
    await persistPatch({ disabledDomains: next }, `Re-enabled on ${domain}`);
  };

  return (
    <div className="page">
      <header className="hero">
        <div className="hero-brand">
          <div className="hero-mark">✓</div>
          <div>
            <h1>ClearWrite Settings</h1>
            <p>100% local Harper WASM grammar engine + optional BYOK AI rewrites.</p>
          </div>
        </div>
      </header>

      <section className="section">
        <h2>General &amp; Local Grammar Engine</h2>
        <p className="section-desc">
          Real-time underlines run entirely offline in your browser via Harper WebAssembly.
          No text leaves your device during normal typing.
        </p>

        <div className="field-row">
          <div>
            <span className="field-label">Enable ClearWrite</span>
            <p className="field-help">
              Automatically check eligible inputs, textareas, and rich-text editors.
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.enabled}
            onChange={(e) => void persistPatch({ enabled: e.target.checked })}
          />
        </div>

        <div className="field-row">
          <div>
            <span className="field-label">English Dialect</span>
            <p className="field-help">
              Controls spelling conventions (e.g., color vs colour) in Harper WASM.
            </p>
          </div>
          <select
            style={{ width: 180 }}
            value={settings.dialect}
            onChange={(e) =>
              void persistPatch({ dialect: e.target.value as DialectName })
            }
          >
            {DIALECTS.map((d) => (
              <option key={d} value={d}>
                {d} English
              </option>
            ))}
          </select>
        </div>

        <div className="field-row">
          <div>
            <span className="field-label">Suppress Native Chrome Spellcheck</span>
            <p className="field-help">
              Prevents duplicate red squigglies by setting spellcheck=&quot;false&quot; while
              active and restoring the original attribute when disabled.
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.suppressNativeSpellcheck}
            onChange={(e) =>
              void persistPatch({ suppressNativeSpellcheck: e.target.checked })
            }
          />
        </div>

        <div className="field-row">
          <div>
            <span className="field-label">Dismissed Issues</span>
            <p className="field-help">
              Clear all previously ignored grammar suggestions so they can be checked again.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-danger-ghost"
            onClick={() =>
              void persistPatch({ ignoredLintsJson: '[]' }, 'Cleared dismissed issues')
            }
          >
            Reset Dismissed
          </button>
        </div>
      </section>

      <section className="section">
        <h2>On-Demand AI Rewrite (BYOK)</h2>
        <p className="section-desc">
          Optional. Your API key is stored locally in <code>chrome.storage.local</code> and
          only called when you explicitly click <strong>AI Rewrite</strong>.
        </p>

        <form onSubmit={(e) => void handleSaveLlm(e)}>
          <div className="form-grid">
            <div className="form-group">
              <label className="field-label" htmlFor="cw-provider">
                Provider
              </label>
              <select
                id="cw-provider"
                value={settings.llm.provider}
                onChange={(e) =>
                  handleProviderChange(e.target.value as LlmProviderId)
                }
              >
                <option value="none">Disabled (Local Harper WASM only)</option>
                <option value="openai">OpenAI</option>
                <option value="gemini">Google Gemini</option>
                <option value="anthropic">Anthropic Claude</option>
                <option value="custom">Custom OpenAI-Compatible (Ollama / OpenRouter / Groq)</option>
              </select>
            </div>

            <div className="form-group">
              <label className="field-label" htmlFor="cw-model">
                Model
              </label>
              <input
                id="cw-model"
                type="text"
                disabled={settings.llm.provider === 'none'}
                placeholder="e.g. gpt-4o-mini, gemini-2.5-flash, llama3.2"
                value={settings.llm.model}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    llm: { ...prev.llm, model: e.target.value },
                  }))
                }
              />
            </div>

            {settings.llm.provider !== 'none' && (
              <div className="form-group full">
                <label className="field-label" htmlFor="cw-apikey">
                  API Key {settings.llm.provider === 'custom' ? '(optional for local Ollama)' : ''}
                </label>
                <div className="input-inline">
                  <input
                    id="cw-apikey"
                    type={showKey ? 'text' : 'password'}
                    autoComplete="off"
                    placeholder="Paste your API key"
                    value={settings.llm.apiKey}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        llm: { ...prev.llm, apiKey: e.target.value },
                      }))
                    }
                  />
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setShowKey((v) => !v)}
                  >
                    {showKey ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>
            )}

            {settings.llm.provider === 'anthropic' && (
              <div className="form-group full">
                <p className="field-help">
                  Requests go directly from this extension&apos;s background service worker to
                  <code> api.anthropic.com</code> using your own key (stored only in{' '}
                  <code>chrome.storage.local</code>). Anthropic requires the{' '}
                  <code>anthropic-dangerous-direct-browser-access</code> header whenever requests
                  originate from a browser extension rather than a backend server.
                </p>
              </div>
            )}

            {settings.llm.provider === 'custom' && (
              <div className="form-group full">
                <label className="field-label" htmlFor="cw-baseurl">
                  OpenAI-Compatible Base URL
                </label>
                <input
                  id="cw-baseurl"
                  type="url"
                  placeholder="http://localhost:11434/v1"
                  value={settings.llm.baseUrl}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      llm: { ...prev.llm, baseUrl: e.target.value },
                    }))
                  }
                />
                <p className="field-help">
                  <code>localhost</code> and <code>127.0.0.1</code> work automatically. For any
                  other host, Chrome will prompt for access to only that domain when you save or
                  test the connection.
                </p>
              </div>
            )}
          </div>

          <div className="actions-bar">
            <button type="submit" className="btn btn-primary">
              Save AI Settings
            </button>
            {settings.llm.provider !== 'none' && (
              <button
                type="button"
                className="btn"
                disabled={testing}
                onClick={() => void handleTestLlm()}
              >
                {testing ? 'Testing…' : 'Test Connection'}
              </button>
            )}
          </div>

          {testBanner && (
            <div className={`banner ${testBanner.ok ? 'ok' : 'err'}`}>
              {testBanner.text}
            </div>
          )}
        </form>
      </section>

      <section className="section">
        <h2>Personal Dictionary</h2>
        <p className="section-desc">
          Custom words, names, and acronyms that Harper should never flag as misspellings.
        </p>

        <form className="input-inline" onSubmit={(e) => void handleAddWord(e)}>
          <input
            type="text"
            placeholder="Add a custom word (e.g. ClearWrite, Kubernetes)"
            value={newWord}
            onChange={(e) => setNewWord(e.target.value)}
          />
          <button type="submit" className="btn btn-primary">
            Add Word
          </button>
        </form>

        {settings.personalDictionary.length === 0 ? (
          <p className="empty-note">No custom words added yet.</p>
        ) : (
          <div className="tag-list">
            {settings.personalDictionary.map((word) => (
              <span key={word} className="tag">
                {word}
                <button
                  type="button"
                  title={`Remove ${word}`}
                  onClick={() => void handleRemoveWord(word)}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
      </section>

      <section className="section">
        <h2>Disabled Websites</h2>
        <p className="section-desc">
          ClearWrite will stay completely inactive on these domains. Passwords, credit-card
          fields, and code editors (Monaco, CodeMirror, Ace) are always skipped automatically.
        </p>

        <form className="input-inline" onSubmit={(e) => void handleAddDomain(e)}>
          <input
            type="text"
            placeholder="e.g. docs.example.com"
            value={newDomain}
            onChange={(e) => setNewDomain(e.target.value)}
          />
          <button type="submit" className="btn">
            Disable Site
          </button>
        </form>

        {settings.disabledDomains.length === 0 ? (
          <p className="empty-note">Active on all eligible websites.</p>
        ) : (
          <div className="tag-list">
            {settings.disabledDomains.map((domain) => (
              <span key={domain} className="tag">
                {domain}
                <button
                  type="button"
                  title={`Re-enable on ${domain}`}
                  onClick={() => void handleRemoveDomain(domain)}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
      </section>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
};
