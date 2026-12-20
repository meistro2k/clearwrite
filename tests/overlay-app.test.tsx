import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  OverlayApp,
  type OverlayCallbacks,
  type OverlayState,
} from '../src/content/overlay-app';
import { DEFAULT_SETTINGS, type ExtensionSettings } from '../src/shared/types';

afterEach(() => {
  cleanup();
});

const noopCallbacks: OverlayCallbacks = {
  onApplySuggestion: vi.fn(),
  onIgnoreLint: vi.fn(),
  onAddToDictionary: vi.fn(),
  onAiRewriteForLint: vi.fn(),
  onApplySentenceRewrite: vi.fn(),
  onAiRewriteSelection: vi.fn(),
  onApplySelectionRewrite: vi.fn(),
  onOpenSelectionPopover: vi.fn(),
  onClosePopover: vi.fn(),
  onPopoverMouseEnter: vi.fn(),
  onPopoverMouseLeave: vi.fn(),
  onOpenSettings: vi.fn(),
};

function makeState(settings: ExtensionSettings): OverlayState {
  const rect = { left: 40, top: 80, width: 64, height: 18 };
  return {
    measuredLints: [
      {
        lint: {
          id: 'lint-1',
          contextHash: '123',
          start: 0,
          end: 9,
          problemText: 'mispelled',
          lintKind: 'Spelling',
          lintKindPretty: 'Spelling',
          category: 'correctness',
          message: 'Did you mean to spell `mispelled` this way?',
          suggestions: [
            { kind: 'replace', replacementText: 'misspelled', label: 'misspelled' },
          ],
        },
        rects: [rect],
      },
    ],
    hoveredLintId: 'lint-1',
    activeAnchorRect: rect,
    selection: null,
    selectionPopoverOpen: false,
    settings,
  };
}

describe('OverlayApp minimal hover card', () => {
  it('omits header, strikeout preview, message, and AI button when BYOK is not configured', () => {
    const { container, queryByText } = render(
      <OverlayApp state={makeState(DEFAULT_SETTINGS)} callbacks={noopCallbacks} />
    );

    expect(queryByText('misspelled')).not.toBeNull();
    expect(queryByText('Dismiss')).not.toBeNull();
    expect(queryByText('+ Dictionary')).not.toBeNull();

    // Minimal UI removals
    expect(container.querySelector('.cw-card-header')).toBeNull();
    expect(container.querySelector('.cw-problem-preview')).toBeNull();
    expect(queryByText(/Did you mean/i)).toBeNull();
    expect(queryByText('Correctness')).toBeNull();
    expect(queryByText('Spelling')).toBeNull();
    expect(queryByText(/AI/i)).toBeNull();
  });

  it('shows the AI button only when BYOK LLM settings are configured', () => {
    const configured: ExtensionSettings = {
      ...DEFAULT_SETTINGS,
      llm: {
        provider: 'openai',
        apiKey: 'sk-test-key',
        model: 'gpt-4o-mini',
        baseUrl: '',
      },
    };

    const { queryByText } = render(
      <OverlayApp state={makeState(configured)} callbacks={noopCallbacks} />
    );

    expect(queryByText('✦ AI')).not.toBeNull();
  });
});
