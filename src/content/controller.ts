import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { isDomainDisabled } from '../shared/storage';
import {
  DEFAULT_SETTINGS,
  type ExtensionSettings,
  type LintSuggestion,
  type RewriteTone,
  type SerializedLint,
  type TabIssueSummary,
} from '../shared/types';
import type { ClearWriteBridge } from './bridge';
import {
  OVERLAY_ROOT_ID,
  resolveEligibleField,
  SpellcheckGuard,
} from './field-detector';
import { OverlayApp, type OverlayCallbacks, type OverlayState } from './overlay-app';
import { OVERLAY_CSS } from './overlay-styles';
import {
  destroySharedMirror,
  measureLintRects,
  type MeasuredLint,
  type UnderlineRect,
} from './text-metrics';
import {
  applyTextEdit,
  computeEditForSuggestion,
  extractFieldText,
  extractSentenceContext,
  getFieldSelection,
  type TextSelectionInfo,
} from './text-model';

const LINT_DEBOUNCE_MS = 160;
const HOVER_OPEN_DELAY_MS = 110;
const HOVER_CLOSE_DELAY_MS = 260;

function summarizeLints(lints: SerializedLint[]): TabIssueSummary {
  const summary: TabIssueSummary = {
    total: lints.length,
    correctness: 0,
    clarity: 0,
    style: 0,
  };
  for (const lint of lints) {
    summary[lint.category] += 1;
  }
  return summary;
}

function pointInRect(x: number, y: number, r: UnderlineRect, pad = 3): boolean {
  return (
    x >= r.left - pad &&
    x <= r.left + r.width + pad &&
    y >= r.top - pad &&
    y <= r.top + r.height + pad
  );
}

export class ClearWriteController {
  private bridge: ClearWriteBridge;
  private settings: ExtensionSettings = DEFAULT_SETTINGS;
  private spellcheckGuard = new SpellcheckGuard();
  private activeField: HTMLElement | null = null;
  private lints: SerializedLint[] = [];
  private measuredLints: MeasuredLint[] = [];
  private hoveredLintId: string | null = null;
  private activeAnchorRect: UnderlineRect | null = null;
  private selection: TextSelectionInfo | null = null;
  private selectionPopoverOpen = false;
  private isPointerInPopover = false;

  private hostEl: HTMLDivElement | null = null;
  private reactRoot: Root | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private unsubscribeSettings: (() => void) | null = null;

  private lintTimer: number | null = null;
  private hoverOpenTimer: number | null = null;
  private hoverCloseTimer: number | null = null;
  private rafId: number | null = null;
  private lintSeq = 0;
  private destroyed = false;

  constructor(bridge: ClearWriteBridge) {
    this.bridge = bridge;
  }

  async start(): Promise<void> {
    this.mountShadowHost();

    try {
      this.settings = await this.bridge.getSettings();
    } catch {
      this.settings = DEFAULT_SETTINGS;
    }

    this.unsubscribeSettings = this.bridge.onSettingsChanged((next) => {
      this.settings = next;
      this.handleSettingsChanged();
    });

    document.addEventListener('focusin', this.onFocusIn, true);
    document.addEventListener('input', this.onInput, true);
    document.addEventListener('scroll', this.onViewportChange, true);
    window.addEventListener('resize', this.onViewportChange, { passive: true });
    document.addEventListener('mousemove', this.onMouseMove, { passive: true });
    document.addEventListener('selectionchange', this.onSelectionChange);
    document.addEventListener('keydown', this.onKeyDown, true);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.scheduleMeasure());
    }

    // Attach immediately if an eligible field is already focused on load
    const initial = resolveEligibleField(document.activeElement);
    if (initial && this.isActiveOnCurrentPage()) {
      this.attachField(initial);
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.clearTimers();
    document.removeEventListener('focusin', this.onFocusIn, true);
    document.removeEventListener('input', this.onInput, true);
    document.removeEventListener('scroll', this.onViewportChange, true);
    window.removeEventListener('resize', this.onViewportChange);
    document.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('selectionchange', this.onSelectionChange);
    document.removeEventListener('keydown', this.onKeyDown, true);
    this.resizeObserver?.disconnect();
    this.unsubscribeSettings?.();
    this.spellcheckGuard.restoreAll();
    this.reactRoot?.unmount();
    this.hostEl?.remove();
    destroySharedMirror();
  }

  /** Programmatically focus & trigger a check on a field (helpful for testing/playground) */
  attachFieldForPreview(el: HTMLElement): void {
    const resolved = resolveEligibleField(el);
    if (resolved && this.isActiveOnCurrentPage()) {
      this.attachField(resolved);
    }
  }

  private isActiveOnCurrentPage(): boolean {
    if (!this.settings.enabled) return false;
    const host = window.location.hostname;
    if (host && isDomainDisabled(host, this.settings)) {
      return false;
    }
    return true;
  }

  private mountShadowHost(): void {
    const existing = document.getElementById(OVERLAY_ROOT_ID);
    if (existing) existing.remove();

    const host = document.createElement('div');
    host.id = OVERLAY_ROOT_ID;
    host.style.position = 'fixed';
    host.style.inset = '0';
    host.style.pointerEvents = 'none';
    host.style.zIndex = '2147483640';

    const shadow = host.attachShadow({ mode: 'open' });
    const styleEl = document.createElement('style');
    styleEl.textContent = OVERLAY_CSS;
    const container = document.createElement('div');
    shadow.appendChild(styleEl);
    shadow.appendChild(container);

    document.documentElement.appendChild(host);
    this.hostEl = host;
    this.reactRoot = createRoot(container);
    this.renderOverlay();
  }

  private handleSettingsChanged(): void {
    if (!this.isActiveOnCurrentPage()) {
      this.spellcheckGuard.restoreAll();
      this.lints = [];
      this.measuredLints = [];
      this.hoveredLintId = null;
      this.activeAnchorRect = null;
      this.selection = null;
      this.selectionPopoverOpen = false;
      this.renderOverlay();
      void this.bridge.reportTabIssues({ total: 0, correctness: 0, clarity: 0, style: 0 });
      return;
    }

    if (this.activeField) {
      this.spellcheckGuard.apply(
        this.activeField,
        this.settings.suppressNativeSpellcheck
      );
      this.scheduleLint(0);
    } else {
      const focused = resolveEligibleField(document.activeElement);
      if (focused) {
        this.attachField(focused);
      }
    }
    this.renderOverlay();
  }

  private attachField(field: HTMLElement): void {
    if (this.activeField === field) {
      this.spellcheckGuard.apply(field, this.settings.suppressNativeSpellcheck);
      this.scheduleLint(0);
      return;
    }

    if (this.activeField) {
      this.resizeObserver?.unobserve(this.activeField);
    }

    this.activeField = field;
    this.lints = [];
    this.measuredLints = [];
    this.hoveredLintId = null;
    this.activeAnchorRect = null;
    this.selection = null;
    this.selectionPopoverOpen = false;

    this.spellcheckGuard.apply(field, this.settings.suppressNativeSpellcheck);
    this.resizeObserver?.observe(field);
    this.scheduleLint(0);
  }

  private onFocusIn = (e: FocusEvent): void => {
    if (!this.isActiveOnCurrentPage()) return;
    const field = resolveEligibleField(e.target);
    if (field) {
      this.attachField(field);
      return;
    }
    // If focus moved to an excluded input/textarea/editable (e.g. password or code editor), detach cleanly
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement ||
      (e.target instanceof HTMLElement && e.target.isContentEditable)
    ) {
      this.detachActiveField();
    }
  };

  private detachActiveField(): void {
    if (this.activeField) {
      this.resizeObserver?.unobserve(this.activeField);
      this.activeField = null;
    }
    this.lints = [];
    this.measuredLints = [];
    this.hoveredLintId = null;
    this.activeAnchorRect = null;
    this.selection = null;
    this.selectionPopoverOpen = false;
    this.renderOverlay();
    void this.bridge.reportTabIssues({ total: 0, correctness: 0, clarity: 0, style: 0 });
  }

  private onInput = (e: Event): void => {
    if (!this.isActiveOnCurrentPage()) return;
    const field = resolveEligibleField(e.target);
    if (!field) return;

    if (this.activeField !== field) {
      this.attachField(field);
      return;
    }

    // Clear stale hover card while actively typing
    this.hoveredLintId = null;
    this.activeAnchorRect = null;
    this.selectionPopoverOpen = false;
    this.scheduleLint(LINT_DEBOUNCE_MS);
  };

  private onViewportChange = (): void => {
    if (!this.activeField || this.lints.length === 0) return;
    this.scheduleMeasure();
  };

  private onSelectionChange = (): void => {
    if (!this.activeField || !this.isActiveOnCurrentPage()) {
      return;
    }
    const sel = getFieldSelection(this.activeField);
    if (!sel) {
      if (this.selection || this.selectionPopoverOpen) {
        this.selection = null;
        this.selectionPopoverOpen = false;
        this.renderOverlay();
      }
      return;
    }
    this.selection = sel;
    this.renderOverlay();
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && (this.hoveredLintId || this.selectionPopoverOpen)) {
      this.hoveredLintId = null;
      this.activeAnchorRect = null;
      this.selectionPopoverOpen = false;
      this.renderOverlay();
    }
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.measuredLints.length === 0) return;
    if (this.isPointerInPopover) return;

    const x = e.clientX;
    const y = e.clientY;

    let hitLint: MeasuredLint | null = null;
    let hitRect: UnderlineRect | null = null;

    for (const m of this.measuredLints) {
      for (const r of m.rects) {
        if (pointInRect(x, y, r, 3)) {
          hitLint = m;
          hitRect = r;
          break;
        }
      }
      if (hitLint) break;
    }

    if (hitLint && hitRect) {
      if (this.hoverCloseTimer !== null) {
        window.clearTimeout(this.hoverCloseTimer);
        this.hoverCloseTimer = null;
      }
      if (this.hoveredLintId === hitLint.lint.id) {
        return;
      }
      if (this.hoverOpenTimer !== null) {
        window.clearTimeout(this.hoverOpenTimer);
      }
      const targetId = hitLint.lint.id;
      const anchor = hitRect;
      this.hoverOpenTimer = window.setTimeout(() => {
        this.hoverOpenTimer = null;
        this.hoveredLintId = targetId;
        this.activeAnchorRect = anchor;
        this.selectionPopoverOpen = false;
        this.renderOverlay();
      }, HOVER_OPEN_DELAY_MS);
    } else {
      if (this.hoverOpenTimer !== null) {
        window.clearTimeout(this.hoverOpenTimer);
        this.hoverOpenTimer = null;
      }
      if (this.hoveredLintId && this.hoverCloseTimer === null) {
        this.hoverCloseTimer = window.setTimeout(() => {
          this.hoverCloseTimer = null;
          if (!this.isPointerInPopover) {
            this.hoveredLintId = null;
            this.activeAnchorRect = null;
            this.renderOverlay();
          }
        }, HOVER_CLOSE_DELAY_MS);
      }
    }
  };

  private scheduleLint(delayMs: number): void {
    if (this.lintTimer !== null) {
      window.clearTimeout(this.lintTimer);
    }
    this.lintTimer = window.setTimeout(() => {
      this.lintTimer = null;
      void this.runLint();
    }, delayMs);
  }

  private async runLint(): Promise<void> {
    const field = this.activeField;
    if (!field || !field.isConnected || !this.isActiveOnCurrentPage() || this.destroyed) {
      return;
    }

    const seq = ++this.lintSeq;
    const { text } = extractFieldText(field);

    if (text.trim().length < 2) {
      this.lints = [];
      this.measuredLints = [];
      this.hoveredLintId = null;
      this.activeAnchorRect = null;
      this.renderOverlay();
      void this.bridge.reportTabIssues({ total: 0, correctness: 0, clarity: 0, style: 0 });
      return;
    }

    try {
      const lints = await this.bridge.lintText(text, 'plaintext');
      if (this.destroyed || seq !== this.lintSeq || this.activeField !== field) {
        return;
      }
      // Verify text hasn't drifted while waiting on background response
      if (extractFieldText(field).text !== text) {
        return;
      }
      this.lints = lints;
      this.measureAndRender();
      void this.bridge.reportTabIssues(summarizeLints(lints));
    } catch {
      // Silently ignore transient messaging errors
    }
  }

  private scheduleMeasure(): void {
    if (this.rafId !== null) return;
    this.rafId = window.requestAnimationFrame(() => {
      this.rafId = null;
      this.measureAndRender();
    });
  }

  private measureAndRender(): void {
    if (!this.activeField || !this.activeField.isConnected) {
      this.measuredLints = [];
      this.hoveredLintId = null;
      this.activeAnchorRect = null;
      this.renderOverlay();
      return;
    }

    this.measuredLints = measureLintRects(this.activeField, this.lints);

    if (this.hoveredLintId) {
      const stillExists = this.measuredLints.find((m) => m.lint.id === this.hoveredLintId);
      if (!stillExists) {
        this.hoveredLintId = null;
        this.activeAnchorRect = null;
      } else {
        this.activeAnchorRect = stillExists.rects[0] ?? null;
      }
    }

    this.renderOverlay();
  }

  private clearTimers(): void {
    if (this.lintTimer !== null) window.clearTimeout(this.lintTimer);
    if (this.hoverOpenTimer !== null) window.clearTimeout(this.hoverOpenTimer);
    if (this.hoverCloseTimer !== null) window.clearTimeout(this.hoverCloseTimer);
    if (this.rafId !== null) window.cancelAnimationFrame(this.rafId);
  }

  private readonly callbacks: OverlayCallbacks = {
    onApplySuggestion: (lint: SerializedLint, suggestion: LintSuggestion) => {
      const field = this.activeField;
      if (!field) return;
      const { text } = extractFieldText(field);
      const edit = computeEditForSuggestion(text, lint, suggestion);
      const applied = applyTextEdit(field, edit.start, edit.end, edit.replacement);
      if (applied) {
        this.hoveredLintId = null;
        this.activeAnchorRect = null;
        this.isPointerInPopover = false;
        this.scheduleLint(20);
      }
    },

    onIgnoreLint: (lint: SerializedLint) => {
      this.hoveredLintId = null;
      this.activeAnchorRect = null;
      this.isPointerInPopover = false;
      this.lints = this.lints.filter((item) => item.id !== lint.id);
      this.measureAndRender();
      void this.bridge.ignoreLint(lint.contextHash).then(() => this.scheduleLint(20));
    },

    onAddToDictionary: (word: string) => {
      this.hoveredLintId = null;
      this.activeAnchorRect = null;
      this.isPointerInPopover = false;
      void this.bridge.addToDictionary(word).then((nextSettings) => {
        this.settings = nextSettings;
        this.scheduleLint(20);
      });
    },

    onAiRewriteForLint: async (lint: SerializedLint, tone: RewriteTone) => {
      const field = this.activeField;
      const { text } = field ? extractFieldText(field) : { text: lint.problemText };
      const { sentence } = extractSentenceContext(text, lint.start, lint.end);
      return this.bridge.aiRewrite({
        text: sentence || lint.problemText,
        tone,
        context: text.slice(0, 600),
      });
    },

    onApplySentenceRewrite: (lint: SerializedLint, rewrittenText: string) => {
      const field = this.activeField;
      if (!field) return;
      const { text } = extractFieldText(field);
      const { sentenceStart, sentenceEnd } = extractSentenceContext(
        text,
        lint.start,
        lint.end
      );
      const applied = applyTextEdit(field, sentenceStart, sentenceEnd, rewrittenText);
      if (applied) {
        this.hoveredLintId = null;
        this.activeAnchorRect = null;
        this.isPointerInPopover = false;
        this.scheduleLint(20);
      }
    },

    onAiRewriteSelection: async (sel: TextSelectionInfo, tone: RewriteTone) => {
      const field = this.activeField;
      const fullText = field ? extractFieldText(field).text : sel.text;
      return this.bridge.aiRewrite({
        text: sel.text,
        tone,
        context: fullText.slice(0, 600),
      });
    },

    onApplySelectionRewrite: (sel: TextSelectionInfo, rewrittenText: string) => {
      const field = this.activeField;
      if (!field) return;
      const applied = applyTextEdit(field, sel.start, sel.end, rewrittenText);
      if (applied) {
        this.selection = null;
        this.selectionPopoverOpen = false;
        this.scheduleLint(20);
      }
    },

    onOpenSelectionPopover: () => {
      this.selectionPopoverOpen = true;
      this.renderOverlay();
    },

    onClosePopover: () => {
      this.hoveredLintId = null;
      this.activeAnchorRect = null;
      this.selectionPopoverOpen = false;
      this.isPointerInPopover = false;
      this.renderOverlay();
    },

    onPopoverMouseEnter: () => {
      this.isPointerInPopover = true;
      if (this.hoverCloseTimer !== null) {
        window.clearTimeout(this.hoverCloseTimer);
        this.hoverCloseTimer = null;
      }
    },

    onPopoverMouseLeave: () => {
      this.isPointerInPopover = false;
      if (this.hoverCloseTimer !== null) {
        window.clearTimeout(this.hoverCloseTimer);
      }
      this.hoverCloseTimer = window.setTimeout(() => {
        this.hoverCloseTimer = null;
        if (!this.isPointerInPopover) {
          this.hoveredLintId = null;
          this.activeAnchorRect = null;
          this.renderOverlay();
        }
      }, HOVER_CLOSE_DELAY_MS);
    },

    onOpenSettings: () => {
      this.bridge.openOptionsPage();
    },
  };

  private renderOverlay(): void {
    if (!this.reactRoot || this.destroyed) return;
    const state: OverlayState = {
      measuredLints: this.measuredLints,
      hoveredLintId: this.hoveredLintId,
      activeAnchorRect: this.activeAnchorRect,
      selection: this.selection,
      selectionPopoverOpen: this.selectionPopoverOpen,
      settings: this.settings,
    };
    this.reactRoot.render(
      React.createElement(OverlayApp, { state, callbacks: this.callbacks })
    );
  }
}

export function mountClearWrite(bridge: ClearWriteBridge): ClearWriteController {
  const controller = new ClearWriteController(bridge);
  void controller.start();
  return controller;
}
