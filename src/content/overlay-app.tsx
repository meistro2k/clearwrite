import React, { useEffect, useState } from 'react';
import { CATEGORY_META } from '../shared/categories';
import { isLlmConfigured } from '../shared/llm';
import type {
  ExtensionSettings,
  LintSuggestion,
  RewriteResult,
  RewriteTone,
  SerializedLint,
} from '../shared/types';
import type { MeasuredLint, UnderlineRect } from './text-metrics';
import type { TextSelectionInfo } from './text-model';

export interface SelectionRewriteTarget {
  selection: TextSelectionInfo;
}

export interface OverlayState {
  measuredLints: MeasuredLint[];
  hoveredLintId: string | null;
  activeAnchorRect: UnderlineRect | null;
  selection: TextSelectionInfo | null;
  selectionPopoverOpen: boolean;
  settings: ExtensionSettings;
}

export interface OverlayCallbacks {
  onApplySuggestion: (lint: SerializedLint, suggestion: LintSuggestion) => void;
  onIgnoreLint: (lint: SerializedLint) => void;
  onAddToDictionary: (word: string) => void;
  onAiRewriteForLint: (lint: SerializedLint, tone: RewriteTone) => Promise<RewriteResult>;
  onApplySentenceRewrite: (lint: SerializedLint, rewrittenText: string) => void;
  onAiRewriteSelection: (selection: TextSelectionInfo, tone: RewriteTone) => Promise<RewriteResult>;
  onApplySelectionRewrite: (selection: TextSelectionInfo, rewrittenText: string) => void;
  onOpenSelectionPopover: () => void;
  onClosePopover: () => void;
  onPopoverMouseEnter: () => void;
  onPopoverMouseLeave: () => void;
  onOpenSettings: () => void;
}

const TONES: Array<{ id: RewriteTone; label: string }> = [
  { id: 'fix', label: 'Fix & Polish' },
  { id: 'clearer', label: 'Clearer' },
  { id: 'concise', label: 'Concise' },
  { id: 'formal', label: 'Formal' },
  { id: 'friendly', label: 'Friendly' },
];

function computePopoverPosition(
  anchor: UnderlineRect,
  cardHeightEstimate = 96,
  cardWidthEstimate = 316
): {
  left: number;
  top: number;
} {
  const cardWidth = cardWidthEstimate;
  const margin = 12;
  const gap = 6;

  const vw = window.innerWidth;
  const vh = window.innerHeight;

  let left = anchor.left;
  if (left + cardWidth + margin > vw) {
    left = vw - cardWidth - margin;
  }
  if (left < margin) {
    left = margin;
  }

  let top = anchor.top + anchor.height + gap;
  if (top + cardHeightEstimate + margin > vh && anchor.top - cardHeightEstimate - gap > margin) {
    top = anchor.top - cardHeightEstimate - gap;
  } else if (top + cardHeightEstimate + margin > vh) {
    top = Math.max(margin, vh - cardHeightEstimate - margin);
  }

  return { left, top };
}

function hexToTint(hex: string): string {
  if (hex === '#E11D48') return 'rgba(225, 29, 72, 0.11)';
  if (hex === '#2563EB') return 'rgba(37, 99, 235, 0.11)';
  return 'rgba(124, 58, 237, 0.11)';
}

export const OverlayApp: React.FC<{
  state: OverlayState;
  callbacks: OverlayCallbacks;
}> = ({ state, callbacks }) => {
  const {
    measuredLints,
    hoveredLintId,
    activeAnchorRect,
    selection,
    selectionPopoverOpen,
    settings,
  } = state;

  const activeMeasured = hoveredLintId
    ? measuredLints.find((m) => m.lint.id === hoveredLintId) ?? null
    : null;

  const [aiExpanded, setAiExpanded] = useState(false);
  const [selectedTone, setSelectedTone] = useState<RewriteTone>('fix');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<RewriteResult | null>(null);

  // Reset AI state whenever the active lint or selection popover switches
  useEffect(() => {
    setAiExpanded(false);
    setAiLoading(false);
    setAiError(null);
    setAiResult(null);
  }, [hoveredLintId, selectionPopoverOpen]);

  const llmReady = isLlmConfigured(settings.llm);

  const runLintRewrite = async (lint: SerializedLint, tone: RewriteTone) => {
    setSelectedTone(tone);
    setAiExpanded(true);
    if (!llmReady) {
      setAiError(null);
      setAiResult(null);
      return;
    }
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await callbacks.onAiRewriteForLint(lint, tone);
      setAiResult(res);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : String(err));
      setAiResult(null);
    } finally {
      setAiLoading(false);
    }
  };

  const runSelectionRewrite = async (sel: TextSelectionInfo, tone: RewriteTone) => {
    setSelectedTone(tone);
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await callbacks.onAiRewriteSelection(sel, tone);
      setAiResult(res);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : String(err));
      setAiResult(null);
    } finally {
      setAiLoading(false);
    }
  };

  const preventFocusSteal = (e: React.MouseEvent) => {
    e.preventDefault();
  };

  const popoverAnchor = activeAnchorRect ?? activeMeasured?.rects[0] ?? null;
  const popoverPos =
    activeMeasured && popoverAnchor
      ? computePopoverPosition(
          popoverAnchor,
          aiExpanded ? 260 : 92,
          aiExpanded ? 316 : 260
        )
      : null;

  const selectionRect = selection?.rect ?? null;
  const selectionAnchor: UnderlineRect | null = selectionRect
    ? {
        left: selectionRect.left,
        top: selectionRect.top,
        width: Math.max(selectionRect.width, 20),
        height: Math.max(selectionRect.height, 18),
      }
    : null;

  return (
    <div className="cw-layer" data-clearwrite-layer="true">
      {/* Inline color-coded underlines */}
      {measuredLints.map(({ lint, rects }) => {
        const meta = CATEGORY_META[lint.category];
        const isActive = lint.id === hoveredLintId;
        return rects.map((r, idx) => (
          <div
            key={`${lint.id}-${idx}`}
            className={`cw-underline${isActive ? ' is-active' : ''}`}
            data-cw-lint-id={lint.id}
            data-cw-category={lint.category}
            style={
              {
                left: `${r.left}px`,
                top: `${r.top}px`,
                width: `${r.width}px`,
                height: `${r.height}px`,
                '--cw-tint': hexToTint(meta.color),
              } as React.CSSProperties
            }
          >
            <span
              className="cw-underline-bar"
              style={{ backgroundColor: meta.color }}
            />
          </div>
        ));
      })}

      {/* Minimal hover card for active underlined issue */}
      {activeMeasured && popoverPos && (
        <div
          className={`cw-popover${aiExpanded ? '' : ' is-compact'}`}
          role="dialog"
          aria-label="ClearWrite suggestion"
          style={{ left: `${popoverPos.left}px`, top: `${popoverPos.top}px` }}
          onMouseEnter={callbacks.onPopoverMouseEnter}
          onMouseLeave={callbacks.onPopoverMouseLeave}
          onMouseDown={preventFocusSteal}
        >
          {(() => {
            const { lint } = activeMeasured;
            const isSpelling =
              lint.lintKind === 'Spelling' || lint.lintKind === 'Typo';

            return (
              <>
                <div className="cw-card-body">
                  {lint.suggestions.length > 0 ? (
                    <div className="cw-suggestions">
                      {lint.suggestions.map((sug, i) => (
                        <button
                          key={`${lint.id}-sug-${i}`}
                          type="button"
                          className={`cw-sug-btn${i === 0 && sug.kind !== 'remove' ? ' is-primary' : ''}${sug.kind === 'remove' ? ' is-remove' : ''}`}
                          onMouseDown={preventFocusSteal}
                          onClick={() => callbacks.onApplySuggestion(lint, sug)}
                        >
                          {sug.label}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="cw-message">{lint.message}</p>
                  )}
                </div>

                <div className="cw-card-footer">
                  <div className="cw-footer-left">
                    <button
                      type="button"
                      className="cw-ghost-btn"
                      onMouseDown={preventFocusSteal}
                      onClick={() => callbacks.onIgnoreLint(lint)}
                    >
                      Dismiss
                    </button>
                    {isSpelling && lint.problemText && (
                      <button
                        type="button"
                        className="cw-ghost-btn"
                        onMouseDown={preventFocusSteal}
                        onClick={() => callbacks.onAddToDictionary(lint.problemText)}
                      >
                        + Dictionary
                      </button>
                    )}
                  </div>

                  {llmReady && (
                    <button
                      type="button"
                      className="cw-ai-trigger"
                      onMouseDown={preventFocusSteal}
                      onClick={() =>
                        aiExpanded
                          ? setAiExpanded(false)
                          : void runLintRewrite(lint, selectedTone)
                      }
                    >
                      ✦ AI
                    </button>
                  )}
                </div>

                {llmReady && aiExpanded && (
                  <div className="cw-ai-panel">
                    <div className="cw-tone-row">
                          {TONES.map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              className={`cw-tone-chip${selectedTone === t.id ? ' is-selected' : ''}`}
                              onMouseDown={preventFocusSteal}
                              onClick={() => void runLintRewrite(lint, t.id)}
                            >
                              {t.label}
                            </button>
                          ))}
                        </div>

                        {aiLoading && (
                          <p className="cw-ai-note">Rewriting sentence with {settings.llm.model}…</p>
                        )}
                        {aiError && <div className="cw-ai-error">{aiError}</div>}
                    {aiResult && !aiLoading && (
                      <>
                        <div className="cw-ai-result">{aiResult.rewrittenText}</div>
                        {aiResult.explanation && (
                          <p className="cw-ai-note">{aiResult.explanation}</p>
                        )}
                        <div className="cw-ai-actions">
                          <button
                            type="button"
                            className="cw-sug-btn is-primary"
                            onMouseDown={preventFocusSteal}
                            onClick={() =>
                              callbacks.onApplySentenceRewrite(
                                lint,
                                aiResult.rewrittenText
                              )
                            }
                          >
                            Replace sentence
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </>
            );
          })()}
        </div>
      )}

      {/* Selection-triggered floating AI Rewrite pill (when LLM configured and no hover card open) */}
      {!activeMeasured && selection && selectionAnchor && llmReady && !selectionPopoverOpen && (
        <button
          type="button"
          className="cw-selection-pill"
          style={{
            left: `${Math.min(Math.max(12, selectionAnchor.left), window.innerWidth - 130)}px`,
            top: `${Math.max(10, selectionAnchor.top - 34)}px`,
          }}
          onMouseDown={preventFocusSteal}
          onClick={() => {
            callbacks.onOpenSelectionPopover();
            void runSelectionRewrite(selection, 'fix');
          }}
        >
          ✦ AI Rewrite
        </button>
      )}

      {/* Selection-triggered AI Rewrite popover */}
      {!activeMeasured && selection && selectionAnchor && selectionPopoverOpen && (
        <div
          className="cw-popover"
          role="dialog"
          aria-label="ClearWrite AI Rewrite"
          style={computePopoverPosition(selectionAnchor, 260)}
          onMouseDown={preventFocusSteal}
        >
          <div className="cw-card-header">
            <div className="cw-badge-group">
              <span className="cw-dot" style={{ backgroundColor: '#7C3AED' }} />
              <span className="cw-category">AI Rewrite</span>
              <span className="cw-kind">{settings.llm.model}</span>
            </div>
            <button
              type="button"
              className="cw-close-btn"
              onMouseDown={preventFocusSteal}
              onClick={callbacks.onClosePopover}
            >
              ×
            </button>
          </div>
          <div className="cw-ai-panel" style={{ borderTop: 'none' }}>
            <div className="cw-tone-row">
              {TONES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`cw-tone-chip${selectedTone === t.id ? ' is-selected' : ''}`}
                  onMouseDown={preventFocusSteal}
                  onClick={() => void runSelectionRewrite(selection, t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {aiLoading && <p className="cw-ai-note">Rewriting selection…</p>}
            {aiError && <div className="cw-ai-error">{aiError}</div>}
            {aiResult && !aiLoading && (
              <>
                <div className="cw-ai-result">{aiResult.rewrittenText}</div>
                {aiResult.explanation && (
                  <p className="cw-ai-note">{aiResult.explanation}</p>
                )}
                <div className="cw-ai-actions">
                  <button
                    type="button"
                    className="cw-sug-btn is-primary"
                    onMouseDown={preventFocusSteal}
                    onClick={() =>
                      callbacks.onApplySelectionRewrite(selection, aiResult.rewrittenText)
                    }
                  >
                    Replace selection
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
