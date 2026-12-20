import { HarperEngine } from './harper-engine';
import { rewriteWithLlm, testLlmConnection } from '../shared/llm';
import { loadSettings, saveSettings } from '../shared/storage';
import type {
  ExtensionSettings,
  RuntimeMessage,
  RuntimeResponse,
  TabIssueSummary,
} from '../shared/types';

const engine = new HarperEngine();
const tabSummaries = new Map<number, TabIssueSummary>();

async function ensureEngineSynced(): Promise<ExtensionSettings> {
  const settings = await loadSettings();
  await engine.syncConfig({
    dialect: settings.dialect,
    personalDictionary: settings.personalDictionary,
    ignoredLintsJson: settings.ignoredLintsJson,
  });
  return settings;
}

async function updateTabBadge(tabId: number, summary: TabIssueSummary): Promise<void> {
  tabSummaries.set(tabId, summary);
  try {
    const text = summary.total > 0 ? String(Math.min(summary.total, 99)) : '';
    await chrome.action.setBadgeText({ tabId, text });
    if (summary.total > 0) {
      const color =
        summary.correctness > 0
          ? '#E11D48'
          : summary.clarity > 0
            ? '#2563EB'
            : '#7C3AED';
      await chrome.action.setBadgeBackgroundColor({ tabId, color });
    }
  } catch {
    // Tab may already be closed
  }
}

async function broadcastSettingsUpdated(settings: ExtensionSettings): Promise<void> {
  try {
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (typeof tab.id === 'number') {
        chrome.tabs
          .sendMessage(tab.id, { type: 'SETTINGS_UPDATED', settings })
          .catch(() => {
            // Ignore tabs without content script (chrome:// pages, etc.)
          });
      }
    }
  } catch {
    // Ignore broadcast failures
  }
}

async function handleMessage(
  msg: RuntimeMessage,
  sender: chrome.runtime.MessageSender
): Promise<RuntimeResponse> {
  switch (msg.type) {
    case 'LINT_TEXT': {
      await ensureEngineSynced();
      const lints = await engine.lint(msg.text, msg.language ?? 'plaintext');
      return { ok: true, data: lints };
    }

    case 'IGNORE_LINT': {
      await ensureEngineSynced();
      const exported = await engine.ignoreLintByHash(msg.contextHash);
      const updated = await saveSettings({ ignoredLintsJson: exported });
      await broadcastSettingsUpdated(updated);
      return { ok: true, data: exported };
    }

    case 'ADD_TO_DICTIONARY': {
      const clean = msg.word.trim();
      const current = await loadSettings();
      const nextWords = Array.from(new Set([...current.personalDictionary, clean])).filter(
        Boolean
      );
      await engine.addWord(clean);
      const updated = await saveSettings({ personalDictionary: nextWords });
      await broadcastSettingsUpdated(updated);
      return { ok: true, data: updated };
    }

    case 'AI_REWRITE': {
      const settings = await loadSettings();
      const result = await rewriteWithLlm(settings.llm, msg.payload);
      return { ok: true, data: result };
    }

    case 'TEST_LLM_CONNECTION': {
      const result = await testLlmConnection(msg.config);
      return { ok: true, data: result };
    }

    case 'GET_SETTINGS': {
      const settings = await loadSettings();
      return { ok: true, data: settings };
    }

    case 'UPDATE_SETTINGS': {
      const updated = await saveSettings(msg.patch);
      await engine.syncConfig({
        dialect: updated.dialect,
        personalDictionary: updated.personalDictionary,
        ignoredLintsJson: updated.ignoredLintsJson,
      });
      await broadcastSettingsUpdated(updated);
      return { ok: true, data: updated };
    }

    case 'TOGGLE_DOMAIN': {
      const current = await loadSettings();
      const normalized = msg.domain.toLowerCase().trim();
      const set = new Set(current.disabledDomains);
      if (msg.disabled) {
        set.add(normalized);
      } else {
        set.delete(normalized);
      }
      const updated = await saveSettings({ disabledDomains: Array.from(set) });
      await broadcastSettingsUpdated(updated);
      return { ok: true, data: updated };
    }

    case 'REPORT_TAB_ISSUES': {
      if (typeof sender.tab?.id === 'number') {
        await updateTabBadge(sender.tab.id, msg.summary);
      }
      return { ok: true, data: null };
    }

    case 'GET_TAB_ISSUES': {
      const summary = tabSummaries.get(msg.tabId) ?? {
        total: 0,
        correctness: 0,
        clarity: 0,
        style: 0,
      };
      return { ok: true, data: summary };
    }

    default:
      return { ok: false, error: 'Unknown message type.' };
  }
}

chrome.runtime.onMessage.addListener((msg: RuntimeMessage, sender, sendResponse) => {
  handleMessage(msg, sender)
    .then((response) => sendResponse(response))
    .catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      sendResponse({ ok: false, error: message } satisfies RuntimeResponse);
    });
  return true; // Keep message channel open for async response
});

chrome.tabs.onRemoved.addListener((tabId) => {
  tabSummaries.delete(tabId);
});

// Warm up Harper WASM shortly after service worker start
ensureEngineSynced().catch(() => {
  // Will retry lazily on first lint request
});
