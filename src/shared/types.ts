export type IssueCategory = 'correctness' | 'clarity' | 'style';

export type SuggestionAction = 'replace' | 'remove' | 'insert_after';

export interface LintSuggestion {
  kind: SuggestionAction;
  replacementText: string;
  /** Human-readable button label for the hover card */
  label: string;
}

export interface SerializedLint {
  id: string;
  contextHash: string;
  start: number;
  end: number;
  problemText: string;
  lintKind: string;
  lintKindPretty: string;
  category: IssueCategory;
  message: string;
  suggestions: LintSuggestion[];
}

export type DialectName = 'American' | 'British' | 'Australian' | 'Canadian' | 'Indian';

export type LlmProviderId = 'none' | 'openai' | 'gemini' | 'anthropic' | 'custom';

export type RewriteTone = 'fix' | 'clearer' | 'concise' | 'formal' | 'friendly';

export interface LlmConfig {
  provider: LlmProviderId;
  apiKey: string;
  model: string;
  baseUrl: string;
}

export interface ExtensionSettings {
  enabled: boolean;
  dialect: DialectName;
  suppressNativeSpellcheck: boolean;
  disabledDomains: string[];
  personalDictionary: string[];
  ignoredLintsJson: string;
  llm: LlmConfig;
}

export interface RewriteRequest {
  text: string;
  tone: RewriteTone;
  context?: string;
}

export interface RewriteResult {
  rewrittenText: string;
  explanation?: string;
  provider: LlmProviderId;
  model: string;
}

export interface TabIssueSummary {
  total: number;
  correctness: number;
  clarity: number;
  style: number;
}

export type RuntimeMessage =
  | { type: 'LINT_TEXT'; text: string; language?: 'plaintext' | 'markdown' }
  | { type: 'IGNORE_LINT'; contextHash: string }
  | { type: 'ADD_TO_DICTIONARY'; word: string }
  | { type: 'AI_REWRITE'; payload: RewriteRequest }
  | { type: 'TEST_LLM_CONNECTION'; config: LlmConfig }
  | { type: 'GET_SETTINGS' }
  | { type: 'UPDATE_SETTINGS'; patch: Partial<ExtensionSettings> }
  | { type: 'TOGGLE_DOMAIN'; domain: string; disabled: boolean }
  | { type: 'REPORT_TAB_ISSUES'; summary: TabIssueSummary }
  | { type: 'GET_TAB_ISSUES'; tabId: number };

export type RuntimeResponse<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export const DEFAULT_LLM_MODELS: Record<Exclude<LlmProviderId, 'none'>, string> = {
  openai: 'gpt-4o-mini',
  gemini: 'gemini-2.5-flash',
  anthropic: 'claude-haiku-4-5',
  custom: 'llama3.2',
};

export const DEFAULT_CUSTOM_BASE_URL = 'http://localhost:11434/v1';

export const DEFAULT_SETTINGS: ExtensionSettings = {
  enabled: true,
  dialect: 'American',
  suppressNativeSpellcheck: true,
  disabledDomains: [],
  personalDictionary: [],
  ignoredLintsJson: '[]',
  llm: {
    provider: 'none',
    apiKey: '',
    model: 'gpt-4o-mini',
    baseUrl: DEFAULT_CUSTOM_BASE_URL,
  },
};
