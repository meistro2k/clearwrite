import type { SerializedLint } from '../shared/types';
import {
  createRangeFromOffsets,
  extractFieldText,
  isTextControl,
} from './text-model';

export interface UnderlineRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface MeasuredLint {
  lint: SerializedLint;
  rects: UnderlineRect[];
}

const MIRROR_STYLE_PROPS: ReadonlyArray<keyof CSSStyleDeclaration> = [
  'direction',
  'boxSizing',
  'width',
  'height',
  'overflowX',
  'overflowY',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'borderStyle',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'fontStyle',
  'fontVariant',
  'fontWeight',
  'fontStretch',
  'fontSize',
  'lineHeight',
  'fontFamily',
  'textAlign',
  'textTransform',
  'textIndent',
  'textDecoration',
  'letterSpacing',
  'wordSpacing',
  'tabSize',
  'wordBreak',
  'overflowWrap',
];

let sharedMirror: HTMLDivElement | null = null;

function getMirrorElement(): HTMLDivElement {
  if (sharedMirror && sharedMirror.isConnected) {
    return sharedMirror;
  }
  const div = document.createElement('div');
  div.setAttribute('aria-hidden', 'true');
  div.style.position = 'fixed';
  div.style.top = '-99999px';
  div.style.left = '-99999px';
  div.style.visibility = 'hidden';
  div.style.pointerEvents = 'none';
  div.style.contain = 'layout style';
  document.documentElement.appendChild(div);
  sharedMirror = div;
  return div;
}

export function destroySharedMirror(): void {
  if (sharedMirror) {
    sharedMirror.remove();
    sharedMirror = null;
  }
}

interface ClipBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function getVisibleClipBox(el: HTMLElement): ClipBox {
  const rect = el.getBoundingClientRect();
  const cs = window.getComputedStyle(el);
  const bl = parseFloat(cs.borderLeftWidth) || 0;
  const bt = parseFloat(cs.borderTopWidth) || 0;
  const br = parseFloat(cs.borderRightWidth) || 0;
  const bb = parseFloat(cs.borderBottomWidth) || 0;

  return {
    left: Math.max(0, rect.left + bl),
    top: Math.max(0, rect.top + bt),
    right: Math.min(window.innerWidth, rect.right - br),
    bottom: Math.min(window.innerHeight, rect.bottom - bb),
  };
}

function clipRect(r: UnderlineRect, clip: ClipBox): UnderlineRect | null {
  const left = Math.max(r.left, clip.left);
  const top = Math.max(r.top, clip.top);
  const right = Math.min(r.left + r.width, clip.right);
  const bottom = Math.min(r.top + r.height, clip.bottom);
  const width = right - left;
  const height = bottom - top;
  if (width < 2 || height < 2) {
    return null;
  }
  return { left, top, width, height };
}

/**
 * Measures viewport-relative bounding rects for all lints inside an active field.
 * Uses a single-pass mirror div for <input>/<textarea> and Range.getClientRects() for contenteditable.
 */
export function measureLintRects(
  el: HTMLElement,
  lints: SerializedLint[]
): MeasuredLint[] {
  if (lints.length === 0 || !el.isConnected) {
    return [];
  }

  const fieldRect = el.getBoundingClientRect();
  if (fieldRect.width === 0 || fieldRect.height === 0) {
    return [];
  }

  const clip = getVisibleClipBox(el);
  if (clip.right <= clip.left || clip.bottom <= clip.top) {
    return [];
  }

  if (isTextControl(el)) {
    return measureTextControlLints(el, lints, fieldRect, clip);
  }
  return measureContentEditableLints(el, lints, clip);
}

function measureTextControlLints(
  el: HTMLInputElement | HTMLTextAreaElement,
  lints: SerializedLint[],
  fieldRect: DOMRect,
  clip: ClipBox
): MeasuredLint[] {
  const value = el.value;
  const mirror = getMirrorElement();
  const cs = window.getComputedStyle(el);

  for (const prop of MIRROR_STYLE_PROPS) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (mirror.style as any)[prop] = cs[prop];
  }

  const isSingleLine = el instanceof HTMLInputElement;
  mirror.style.whiteSpace = isSingleLine ? 'pre' : 'pre-wrap';
  mirror.style.overflowWrap = isSingleLine ? 'normal' : 'break-word';
  mirror.style.width = `${fieldRect.width}px`;
  mirror.style.height = 'auto';

  // Sort lints by start offset and skip overlaps so we build the mirror DOM in one single pass
  const sorted = [...lints].sort((a, b) => a.start - b.start);
  const frag = document.createDocumentFragment();
  const spanMap = new Map<string, HTMLSpanElement>();
  let cursor = 0;

  for (const lint of sorted) {
    const start = Math.max(0, Math.min(lint.start, value.length));
    const end = Math.max(start, Math.min(lint.end, value.length));
    if (start < cursor || end <= start) {
      continue;
    }
    if (start > cursor) {
      frag.appendChild(document.createTextNode(value.slice(cursor, start)));
    }
    const span = document.createElement('span');
    span.textContent = value.slice(start, end);
    frag.appendChild(span);
    spanMap.set(lint.id, span);
    cursor = end;
  }

  if (cursor < value.length) {
    frag.appendChild(document.createTextNode(value.slice(cursor)));
  } else {
    frag.appendChild(document.createTextNode('\u200b'));
  }

  mirror.replaceChildren(frag);
  const mirrorRect = mirror.getBoundingClientRect();
  const offsetX = fieldRect.left - mirrorRect.left - el.scrollLeft;
  const offsetY = fieldRect.top - mirrorRect.top - el.scrollTop;

  const measured: MeasuredLint[] = [];
  for (const lint of sorted) {
    const span = spanMap.get(lint.id);
    if (!span) continue;
    const rawRects = Array.from(span.getClientRects());
    const rects: UnderlineRect[] = [];
    for (const r of rawRects) {
      const shifted: UnderlineRect = {
        left: r.left + offsetX,
        top: r.top + offsetY,
        width: r.width,
        height: r.height,
      };
      const clipped = clipRect(shifted, clip);
      if (clipped) {
        rects.push(clipped);
      }
    }
    if (rects.length > 0) {
      measured.push({ lint, rects });
    }
  }

  return measured;
}

function measureContentEditableLints(
  el: HTMLElement,
  lints: SerializedLint[],
  clip: ClipBox
): MeasuredLint[] {
  const extracted = extractFieldText(el);
  const measured: MeasuredLint[] = [];

  for (const lint of lints) {
    const range = createRangeFromOffsets(extracted.segments, lint.start, lint.end);
    if (!range) continue;

    const rawRects = Array.from(range.getClientRects());
    const rects: UnderlineRect[] = [];
    for (const r of rawRects) {
      const clipped = clipRect(
        { left: r.left, top: r.top, width: r.width, height: r.height },
        clip
      );
      if (clipped) {
        rects.push(clipped);
      }
    }
    if (rects.length > 0) {
      measured.push({ lint, rects });
    }
  }

  return measured;
}
