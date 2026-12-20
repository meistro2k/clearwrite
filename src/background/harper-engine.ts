import {
  createBinaryModuleFromUrl,
  Dialect,
  LocalLinter,
  SuggestionKind,
  type BinaryModule,
  type Lint,
} from 'harper.js';
import { classifyLintCategory } from '../shared/categories';
import type {
  DialectName,
  LintSuggestion,
  SerializedLint,
  SuggestionAction,
} from '../shared/types';

const DIALECT_MAP: Record<DialectName, Dialect> = {
  American: Dialect.American,
  British: Dialect.British,
  Australian: Dialect.Australian,
  Canadian: Dialect.Canadian,
  Indian: Dialect.Indian,
};

function mapSuggestionKind(kind: SuggestionKind): SuggestionAction {
  switch (kind) {
    case SuggestionKind.Remove:
      return 'remove';
    case SuggestionKind.InsertAfter:
      return 'insert_after';
    case SuggestionKind.Replace:
    default:
      return 'replace';
  }
}

function buildSuggestionLabel(
  kind: SuggestionAction,
  replacementText: string,
  problemText: string
): string {
  if (kind === 'remove') {
    return `Remove "${problemText}"`;
  }
  if (kind === 'insert_after') {
    return `Insert "${replacementText}"`;
  }
  return replacementText || '(empty)';
}

export interface HarperEngineOptions {
  wasmUrl?: string;
  binaryModule?: BinaryModule;
  dialect?: DialectName;
}

/**
 * Reusable Harper WASM engine wrapper.
 * Runs cleanly inside Chrome MV3 Service Workers, browser pages (playground), and Node/Vitest.
 */
export class HarperEngine {
  private linter: LocalLinter | null = null;
  private initPromise: Promise<LocalLinter> | null = null;
  private dialect: DialectName;
  private wasmUrl?: string;
  private binaryModule?: BinaryModule;
  private loadedWords: string[] = [];
  private loadedIgnoredJson = '[]';

  constructor(options: HarperEngineOptions = {}) {
    this.dialect = options.dialect ?? 'American';
    this.wasmUrl = options.wasmUrl;
    this.binaryModule = options.binaryModule;
  }

  private resolveBinary(): BinaryModule {
    if (this.binaryModule) {
      return this.binaryModule;
    }
    if (this.wasmUrl) {
      return createBinaryModuleFromUrl(this.wasmUrl, 'full');
    }
    if (typeof chrome !== 'undefined' && chrome.runtime?.getURL) {
      return createBinaryModuleFromUrl(chrome.runtime.getURL('harper_wasm_bg.wasm'), 'full');
    }
    return createBinaryModuleFromUrl('/harper_wasm_bg.wasm', 'full');
  }

  async ensureReady(): Promise<LocalLinter> {
    if (this.linter) {
      return this.linter;
    }
    if (!this.initPromise) {
      this.initPromise = (async () => {
        const binary = this.resolveBinary();
        const linter = new LocalLinter({
          binary,
          dialect: DIALECT_MAP[this.dialect] ?? Dialect.American,
        });
        await linter.setup();
        if (this.loadedWords.length > 0) {
          await linter.importWords(this.loadedWords);
        }
        if (this.loadedIgnoredJson && this.loadedIgnoredJson !== '[]') {
          try {
            await linter.importIgnoredLints(this.loadedIgnoredJson);
          } catch {
            // Ignore malformed persisted hashes
          }
        }
        this.linter = linter;
        return linter;
      })();
    }
    return this.initPromise;
  }

  async syncConfig(config: {
    dialect: DialectName;
    personalDictionary: string[];
    ignoredLintsJson: string;
  }): Promise<void> {
    const linter = await this.ensureReady();

    if (config.dialect !== this.dialect) {
      this.dialect = config.dialect;
      await linter.setDialect(DIALECT_MAP[config.dialect] ?? Dialect.American);
    }

    const nextWordsKey = config.personalDictionary.join('\u0000');
    const prevWordsKey = this.loadedWords.join('\u0000');
    if (nextWordsKey !== prevWordsKey) {
      this.loadedWords = [...config.personalDictionary];
      await linter.clearWords();
      if (this.loadedWords.length > 0) {
        await linter.importWords(this.loadedWords);
      }
    }

    if (config.ignoredLintsJson !== this.loadedIgnoredJson) {
      this.loadedIgnoredJson = config.ignoredLintsJson || '[]';
      await linter.clearIgnoredLints();
      if (this.loadedIgnoredJson !== '[]') {
        try {
          await linter.importIgnoredLints(this.loadedIgnoredJson);
        } catch {
          // Ignore malformed JSON
        }
      }
    }
  }

  async lint(
    text: string,
    language: 'plaintext' | 'markdown' = 'plaintext'
  ): Promise<SerializedLint[]> {
    if (!text || text.trim().length < 2) {
      return [];
    }

    const linter = await this.ensureReady();
    const rawLints: Lint[] = await linter.lint(text, {
      language,
      dedup: true,
    });

    const results: SerializedLint[] = [];
    for (let i = 0; i < rawLints.length; i++) {
      const lint = rawLints[i];
      try {
        const span = lint.span();
        const start = span.start;
        const end = span.end;
        span.free();

        const problemText = lint.get_problem_text();
        const lintKind = lint.lint_kind();
        const lintKindPretty = lint.lint_kind_pretty();
        const message = lint.message();
        const category = classifyLintCategory(lintKind, message);

        let contextHash = `${start}:${end}:${lintKind}`;
        try {
          const hash = await linter.contextHash(text, lint);
          contextHash = hash.toString();
        } catch {
          // Fallback deterministic key if contextHash fails
        }

        const rawSuggestions = lint.suggestions();
        const suggestions: LintSuggestion[] = [];
        for (const sug of rawSuggestions) {
          try {
            const action = mapSuggestionKind(sug.kind());
            const replacementText = sug.get_replacement_text();
            suggestions.push({
              kind: action,
              replacementText,
              label: buildSuggestionLabel(action, replacementText, problemText),
            });
          } finally {
            sug.free();
          }
        }

        results.push({
          id: `${start}-${end}-${i}-${lintKind}`,
          contextHash,
          start,
          end,
          problemText,
          lintKind,
          lintKindPretty,
          category,
          message,
          suggestions: suggestions.slice(0, 5),
        });
      } finally {
        lint.free();
      }
    }

    return results;
  }

  async ignoreLintByHash(contextHash: string): Promise<string> {
    const linter = await this.ensureReady();
    try {
      await linter.ignoreLintHash(BigInt(contextHash));
      const exported = await linter.exportIgnoredLints();
      this.loadedIgnoredJson = exported;
      return exported;
    } catch {
      return this.loadedIgnoredJson;
    }
  }

  async addWord(word: string): Promise<void> {
    const clean = word.trim();
    if (!clean) return;
    const linter = await this.ensureReady();
    if (!this.loadedWords.includes(clean)) {
      this.loadedWords.push(clean);
    }
    await linter.importWords([clean]);
  }
}
