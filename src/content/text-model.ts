import type { LintSuggestion, SerializedLint } from '../shared/types';

export interface TextSegment {
  node: Text;
  start: number;
  end: number;
}

export interface ExtractedText {
  text: string;
  segments: TextSegment[];
}

export interface TextSelectionInfo {
  start: number;
  end: number;
  text: string;
  rect: DOMRect | null;
}

const BLOCK_TAGS = new Set([
  'DIV',
  'P',
  'LI',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'BLOCKQUOTE',
  'SECTION',
  'ARTICLE',
  'TR',
]);

export function isTextControl(
  el: HTMLElement
): el is HTMLInputElement | HTMLTextAreaElement {
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
}

/**
 * Extracts normalized plain text plus a UTF-16 offset map back to DOM Text nodes.
 */
export function extractFieldText(el: HTMLElement): ExtractedText {
  if (isTextControl(el)) {
    return { text: el.value, segments: [] };
  }

  const parts: string[] = [];
  const segments: TextSegment[] = [];
  let offset = 0;

  const pushNewline = () => {
    if (offset > 0 && parts[parts.length - 1] !== '\n') {
      parts.push('\n');
      offset += 1;
    }
  };

  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const textNode = node as Text;
      const value = textNode.nodeValue ?? '';
      const parent = textNode.parentElement;
      const isInterBlockWhitespace =
        parent === el &&
        el.children.length > 0 &&
        /^\s+$/.test(value) &&
        value.includes('\n');
      if (value.length > 0 && !isInterBlockWhitespace) {
        segments.push({ node: textNode, start: offset, end: offset + value.length });
        parts.push(value);
        offset += value.length;
      }
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
      return;
    }

    const elem = node as HTMLElement;
    const tag = elem.tagName;
    if (tag === 'BR') {
      parts.push('\n');
      offset += 1;
      return;
    }

    const isBlock = elem !== el && BLOCK_TAGS.has(tag);
    if (isBlock) {
      pushNewline();
    }

    for (let child = elem.firstChild; child; child = child.nextSibling) {
      walk(child);
    }

    if (isBlock) {
      pushNewline();
    }
  };

  walk(el);
  while (parts.length > 0 && parts[parts.length - 1] === '\n') {
    const lastSegmentEnd = segments.length > 0 ? segments[segments.length - 1].end : 0;
    if (offset > lastSegmentEnd) {
      parts.pop();
      offset -= 1;
    } else {
      break;
    }
  }
  return { text: parts.join(''), segments };
}

/**
 * Maps a [start, end) character range in extracted text back to a DOM Range inside contenteditable.
 */
export function createRangeFromOffsets(
  segments: TextSegment[],
  start: number,
  end: number
): Range | null {
  if (segments.length === 0 || start < 0 || end < start) {
    return null;
  }

  let startNode: Text | null = null;
  let startOffset = 0;
  let endNode: Text | null = null;
  let endOffset = 0;

  for (const seg of segments) {
    if (!startNode && start >= seg.start && start <= seg.end) {
      startNode = seg.node;
      startOffset = start - seg.start;
    }
    if (end >= seg.start && end <= seg.end) {
      endNode = seg.node;
      endOffset = end - seg.start;
      break;
    }
  }

  if (!startNode || !endNode) {
    return null;
  }

  const range = document.createRange();
  try {
    range.setStart(startNode, Math.min(startOffset, startNode.length));
    range.setEnd(endNode, Math.min(endOffset, endNode.length));
    return range;
  } catch {
    return null;
  }
}

export interface ComputedEdit {
  start: number;
  end: number;
  replacement: string;
}

/**
 * Computes exact [start, end) and replacement string for a Harper suggestion kind.
 */
export function computeEditForSuggestion(
  text: string,
  lint: SerializedLint,
  suggestion: LintSuggestion
): ComputedEdit {
  if (suggestion.kind === 'insert_after') {
    return {
      start: lint.end,
      end: lint.end,
      replacement: suggestion.replacementText,
    };
  }

  if (suggestion.kind === 'remove') {
    let start = lint.start;
    let end = lint.end;
    // Avoid leaving double spaces when deleting a redundant word
    if (start > 0 && text[start - 1] === ' ' && text[end] === ' ') {
      end += 1;
    }
    return { start, end, replacement: '' };
  }

  return {
    start: lint.start,
    end: lint.end,
    replacement: suggestion.replacementText,
  };
}

function setNativeControlValue(
  el: HTMLInputElement | HTMLTextAreaElement,
  nextValue: string
): void {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor?.set) {
    descriptor.set.call(el, nextValue);
  } else {
    el.value = nextValue;
  }
}

/**
 * Applies a text edit without breaking React/Vue/Lexical/Gmail state or native Ctrl+Z undo.
 */
export function applyTextEdit(
  el: HTMLElement,
  start: number,
  end: number,
  replacement: string
): boolean {
  if (isTextControl(el)) {
    const prevValue = el.value;
    const expectedValue = prevValue.slice(0, start) + replacement + prevValue.slice(end);
    const caretPos = start + replacement.length;

    el.focus({ preventScroll: true });
    try {
      el.setSelectionRange(start, end);
    } catch {
      // Some input types do not support setSelectionRange
    }

    let appliedViaCommand = false;
    try {
      if (typeof document.execCommand === 'function') {
        appliedViaCommand = document.execCommand('insertText', false, replacement);
      }
    } catch {
      appliedViaCommand = false;
    }

    if (!appliedViaCommand || el.value !== expectedValue) {
      setNativeControlValue(el, expectedValue);
      try {
        el.setSelectionRange(caretPos, caretPos);
      } catch {
        // Ignore selection errors
      }
      const inputEvent =
        typeof InputEvent !== 'undefined'
          ? new InputEvent('input', {
              bubbles: true,
              cancelable: false,
              inputType: 'insertReplacementText',
              data: replacement,
            })
          : new Event('input', { bubbles: true });
      el.dispatchEvent(inputEvent);
    }
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  // Contenteditable path
  const extracted = extractFieldText(el);
  const range = createRangeFromOffsets(extracted.segments, start, end);
  if (!range) {
    return false;
  }

  el.focus({ preventScroll: true });
  const selection = window.getSelection();
  if (selection) {
    selection.removeAllRanges();
    selection.addRange(range);
  }

  let applied = false;
  try {
    if (typeof document.execCommand === 'function') {
      applied = document.execCommand('insertText', false, replacement);
    }
  } catch {
    applied = false;
  }

  if (!applied) {
    range.deleteContents();
    if (replacement.length > 0) {
      const textNode = document.createTextNode(replacement);
      range.insertNode(textNode);
      range.setStartAfter(textNode);
      range.collapse(true);
      if (selection) {
        selection.removeAllRanges();
        selection.addRange(range);
      }
    }
    const inputEvent =
      typeof InputEvent !== 'undefined'
        ? new InputEvent('input', {
            bubbles: true,
            cancelable: false,
            inputType: 'insertReplacementText',
            data: replacement,
          })
        : new Event('input', { bubbles: true });
    el.dispatchEvent(inputEvent);
  }

  return true;
}

/**
 * Extracts the current highlighted selection inside the active field (for on-demand AI Rewrite).
 */
export function getFieldSelection(el: HTMLElement): TextSelectionInfo | null {
  if (isTextControl(el)) {
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (end - start < 4) return null;
    const text = el.value.slice(start, end);
    if (!text.trim()) return null;
    return { start, end, text, rect: el.getBoundingClientRect() };
  }

  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
    return null;
  }
  const range = selection.getRangeAt(0);
  if (!el.contains(range.startContainer) || !el.contains(range.endContainer)) {
    return null;
  }
  const selectedText = range.toString();
  if (selectedText.trim().length < 4) {
    return null;
  }

  const extracted = extractFieldText(el);
  const start = resolveDomPointToOffset(extracted.segments, range.startContainer, range.startOffset);
  const end = resolveDomPointToOffset(extracted.segments, range.endContainer, range.endOffset);
  if (start === null || end === null || end <= start) {
    return null;
  }

  const rect = range.getBoundingClientRect();
  return {
    start,
    end,
    text: extracted.text.slice(start, end),
    rect: rect.width > 0 || rect.height > 0 ? rect : el.getBoundingClientRect(),
  };
}

function resolveDomPointToOffset(
  segments: TextSegment[],
  container: Node,
  offset: number
): number | null {
  if (container.nodeType === Node.TEXT_NODE) {
    const seg = segments.find((s) => s.node === container);
    if (seg) {
      return seg.start + Math.min(offset, seg.end - seg.start);
    }
  }
  // If selection anchors on an element boundary, find first/last text segment inside it
  for (const seg of segments) {
    if (container.contains(seg.node)) {
      return offset === 0 ? seg.start : seg.end;
    }
  }
  return null;
}

/**
 * Extracts the surrounding sentence or paragraph context for an issue to improve LLM rewrites.
 */
export function extractSentenceContext(text: string, start: number, end: number): {
  sentenceStart: number;
  sentenceEnd: number;
  sentence: string;
} {
  let sentenceStart = start;
  while (sentenceStart > 0) {
    const ch = text[sentenceStart - 1];
    if (ch === '\n' || ch === '.' || ch === '!' || ch === '?') {
      break;
    }
    sentenceStart--;
  }
  while (sentenceStart < start && /\s/.test(text[sentenceStart])) {
    sentenceStart++;
  }

  let sentenceEnd = end;
  while (sentenceEnd < text.length) {
    const ch = text[sentenceEnd];
    if (ch === '\n') break;
    sentenceEnd++;
    if (ch === '.' || ch === '!' || ch === '?') {
      break;
    }
  }

  return {
    sentenceStart,
    sentenceEnd,
    sentence: text.slice(sentenceStart, sentenceEnd).trim(),
  };
}
