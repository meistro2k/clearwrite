import React, { useEffect, useState } from 'react';
import { isLlmConfigured } from '../shared/llm';
import { isDomainDisabled } from '../shared/storage';
import {
  DEFAULT_SETTINGS,
  type ExtensionSettings,
  type RuntimeMessage,
  type RuntimeResponse,
  type TabIssueSummary,
} from '../shared/types';

import { loadSettings, saveSettings } from '../shared/storage';

function hasChromeRuntime(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.runtime?.sendMessage);
}

async function sendMsg<T>(msg: RuntimeMessage): Promise<T> {
  if (!hasChromeRuntime()) {
    if (msg.type === 'GET_SETTINGS') {
      return (await loadSettings()) as T;
    }
    if (msg.type === 'UPDATE_SETTINGS') {
      return (await saveSettings(msg.patch)) as T;
    }
    if (msg.type === 'TOGGLE_DOMAIN') {
      const current = await loadSettings();
      const set = new Set(current.disabledDomains);
      if (msg.disabled) set.add(msg.domain);
      else set.delete(msg.domain);
      return (await saveSettings({ disabledDomains: Array.from(set) })) as T;
    }
    if (msg.type === 'GET_TAB_ISSUES') {
      return { total: 4, correctness: 3, clarity: 1, style: 0 } as T;
    }
    return null as T;
  }
  const res = (await chrome.runtime.sendMessage(msg)) as RuntimeResponse<T>;
  if (!res?.ok) {
    throw new Error(res?.error || 'Request failed');
  }
  return res.data;
}

export const PopupApp: React.FC = () => {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [domain, setDomain] = useState<string>('');
  const [summary, setSummary] = useState<TabIssueSummary>({
    total: 0,
    correctness: 0,
    clarity: 0,
    style: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const s = await sendMsg<ExtensionSettings>({ type: 'GET_SETTINGS' });
        setSettings(s);

        if (hasChromeRuntime() && chrome.tabs?.query) {
          const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
          if (tab?.url) {
            try {
              const parsed = new URL(tab.url);
              if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
                setDomain(parsed.hostname);
              }
            } catch {
              // Non-standard tab URL (chrome:// etc.)
            }
          }
          if (typeof tab?.id === 'number') {
            const tabSummary = await sendMsg<TabIssueSummary>({
              type: 'GET_TAB_ISSUES',
              tabId: tab.id,
            });
            setSummary(tabSummary);
          }
        } else {
          // Dev preview fallback
          setDomain('github.com');
          setSummary({ total: 4, correctness: 3, clarity: 1, style: 0 });
        }
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const siteDisabled = domain ? isDomainDisabled(domain, settings) : false;

  const toggleGlobal = async (enabled: boolean) => {
    const updated = await sendMsg<ExtensionSettings>({
      type: 'UPDATE_SETTINGS',
      patch: { enabled },
    });
    setSettings(updated);
  };

  const toggleSite = async (enableSite: boolean) => {
    if (!domain) return;
    const updated = await sendMsg<ExtensionSettings>({
      type: 'TOGGLE_DOMAIN',
      domain,
      disabled: !enableSite,
    });
    setSettings(updated);
  };

  const llmConfigured = isLlmConfigured(settings.llm);

  return (
    <div className="popup-shell">
      <header className="popup-header">
        <div className="brand">
          <div className="brand-mark">✓</div>
          <div>
            <h1 className="brand-title">ClearWrite</h1>
            <p className="brand-sub">Private Grammar &amp; AI Assistant</p>
          </div>
        </div>
        <label className="switch" title="Enable ClearWrite globally">
          <input
            type="checkbox"
            checked={settings.enabled}
            disabled={loading}
            onChange={(e) => void toggleGlobal(e.target.checked)}
          />
          <span className="switch-track" />
        </label>
      </header>

      <main className="popup-body">
        <section className="card">
          <div className="row-between">
            <div>
              <p className="domain-label">Current Site</p>
              <p className="domain-name">{domain || 'Unsupported browser page'}</p>
            </div>
            {domain && (
              <label className="switch" title={`Enable ClearWrite on ${domain}`}>
                <input
                  type="checkbox"
                  checked={settings.enabled && !siteDisabled}
                  disabled={!settings.enabled}
                  onChange={(e) => void toggleSite(e.target.checked)}
                />
                <span className="switch-track" />
              </label>
            )}
          </div>
        </section>

        <section className="card">
          <p className="domain-label">Active Field Issues</p>
          <div className="stats-grid">
            <div className="stat-pill red">
              <div className="stat-num">{summary.correctness}</div>
              <div className="stat-caption">Correctness</div>
            </div>
            <div className="stat-pill blue">
              <div className="stat-num">{summary.clarity}</div>
              <div className="stat-caption">Clarity</div>
            </div>
            <div className="stat-pill purple">
              <div className="stat-num">{summary.style}</div>
              <div className="stat-caption">Style</div>
            </div>
          </div>
        </section>

        <div className="status-pills">
          <span className="chip">Harper WASM · {settings.dialect}</span>
          {llmConfigured ? (
            <span className="chip ai">
              AI: {settings.llm.provider} ({settings.llm.model})
            </span>
          ) : (
            <span className="chip muted">AI Rewrite: Not configured</span>
          )}
        </div>
      </main>

      <footer className="popup-footer">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => chrome.runtime.openOptionsPage()}
        >
          Open Settings &amp; BYOK AI
        </button>
      </footer>
    </div>
  );
};
