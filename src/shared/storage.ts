import { DEFAULT_SETTINGS, type ExtensionSettings } from './types';

const STORAGE_KEY = 'clearwrite_settings_v1';

function hasChromeStorage(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);
}

export function mergeSettings(raw: Partial<ExtensionSettings> | undefined | null): ExtensionSettings {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_SETTINGS,
      disabledDomains: [...DEFAULT_SETTINGS.disabledDomains],
      personalDictionary: [...DEFAULT_SETTINGS.personalDictionary],
      llm: { ...DEFAULT_SETTINGS.llm },
    };
  }
  return {
    ...DEFAULT_SETTINGS,
    ...raw,
    disabledDomains: Array.isArray(raw.disabledDomains)
      ? Array.from(new Set(raw.disabledDomains.map((d) => d.toLowerCase().trim()).filter(Boolean)))
      : [],
    personalDictionary: Array.isArray(raw.personalDictionary)
      ? Array.from(new Set(raw.personalDictionary.map((w) => w.trim()).filter(Boolean)))
      : [],
    llm: {
      ...DEFAULT_SETTINGS.llm,
      ...(raw.llm ?? {}),
    },
  };
}

export async function loadSettings(): Promise<ExtensionSettings> {
  if (hasChromeStorage()) {
    const result = await chrome.storage.local.get(STORAGE_KEY);
    return mergeSettings(result[STORAGE_KEY] as Partial<ExtensionSettings> | undefined);
  }
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return mergeSettings(null);
    return mergeSettings(JSON.parse(raw) as Partial<ExtensionSettings>);
  } catch {
    return mergeSettings(null);
  }
}

export async function saveSettings(
  patch: Partial<ExtensionSettings>
): Promise<ExtensionSettings> {
  const current = await loadSettings();
  const next = mergeSettings({
    ...current,
    ...patch,
    llm: patch.llm ? { ...current.llm, ...patch.llm } : current.llm,
  });

  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [STORAGE_KEY]: next });
  } else {
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors in restricted environments
    }
  }
  return next;
}

export function isDomainDisabled(domain: string, settings: ExtensionSettings): boolean {
  const normalized = domain.toLowerCase().trim();
  if (!normalized) return false;
  return settings.disabledDomains.some(
    (d) => normalized === d || normalized.endsWith(`.${d}`)
  );
}
