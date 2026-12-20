import type {
  ExtensionSettings,
  RewriteRequest,
  RewriteResult,
  RuntimeMessage,
  RuntimeResponse,
  SerializedLint,
  TabIssueSummary,
} from '../shared/types';

export interface ClearWriteBridge {
  lintText(text: string, language?: 'plaintext' | 'markdown'): Promise<SerializedLint[]>;
  ignoreLint(contextHash: string): Promise<void>;
  addToDictionary(word: string): Promise<ExtensionSettings>;
  aiRewrite(request: RewriteRequest): Promise<RewriteResult>;
  getSettings(): Promise<ExtensionSettings>;
  reportTabIssues(summary: TabIssueSummary): Promise<void>;
  openOptionsPage(): void;
  onSettingsChanged(listener: (settings: ExtensionSettings) => void): () => void;
}

async function sendRuntimeMessage<T>(msg: RuntimeMessage): Promise<T> {
  const response = (await chrome.runtime.sendMessage(msg)) as RuntimeResponse<T> | undefined;
  if (!response) {
    throw new Error('ClearWrite background service worker did not respond.');
  }
  if (!response.ok) {
    throw new Error(response.error || 'Unknown extension error.');
  }
  return response.data;
}

export function createChromeBridge(): ClearWriteBridge {
  return {
    lintText(text, language = 'plaintext') {
      return sendRuntimeMessage<SerializedLint[]>({ type: 'LINT_TEXT', text, language });
    },
    async ignoreLint(contextHash) {
      await sendRuntimeMessage<string>({ type: 'IGNORE_LINT', contextHash });
    },
    addToDictionary(word) {
      return sendRuntimeMessage<ExtensionSettings>({ type: 'ADD_TO_DICTIONARY', word });
    },
    aiRewrite(payload) {
      return sendRuntimeMessage<RewriteResult>({ type: 'AI_REWRITE', payload });
    },
    getSettings() {
      return sendRuntimeMessage<ExtensionSettings>({ type: 'GET_SETTINGS' });
    },
    async reportTabIssues(summary) {
      try {
        await sendRuntimeMessage<null>({ type: 'REPORT_TAB_ISSUES', summary });
      } catch {
        // Ignore badge reporting failures when tab is navigating
      }
    },
    openOptionsPage() {
      if (chrome.runtime?.openOptionsPage) {
        chrome.runtime.openOptionsPage();
      }
    },
    onSettingsChanged(listener) {
      const handler = (message: unknown) => {
        if (
          message &&
          typeof message === 'object' &&
          (message as { type?: string }).type === 'SETTINGS_UPDATED' &&
          'settings' in message
        ) {
          listener((message as { settings: ExtensionSettings }).settings);
        }
      };
      chrome.runtime.onMessage.addListener(handler);
      return () => chrome.runtime.onMessage.removeListener(handler);
    },
  };
}
