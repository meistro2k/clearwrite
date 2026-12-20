import { describe, expect, it, vi } from 'vitest';
import {
  applyTextEdit,
  computeEditForSuggestion,
  extractFieldText,
  extractSentenceContext,
} from '../src/content/text-model';
import type { SerializedLint } from '../src/shared/types';

function makeLint(overrides: Partial<SerializedLint>): SerializedLint {
  return {
    id: '1',
    contextHash: '1',
    start: 0,
    end: 4,
    problemText: 'test',
    lintKind: 'Spelling',
    lintKindPretty: 'Spelling',
    category: 'correctness',
    message: 'Test',
    suggestions: [],
    ...overrides,
  };
}

describe('text-model', () => {
  it('extracts multi-paragraph contenteditable text with preserved newline boundaries', () => {
    const div = document.createElement('div');
    div.setAttribute('contenteditable', 'true');
    div.innerHTML = '\n  <p>Hello wrld.</p>\n  <p>Second line<br>third line.</p>\n';

    const { text, segments } = extractFieldText(div);
    expect(text).toBe('Hello wrld.\nSecond line\nthird line.');
    expect(segments.length).toBe(3);
    expect(text.slice(segments[0].start, segments[0].end)).toBe('Hello wrld.');
    expect(text.slice(segments[2].start, segments[2].end)).toBe('third line.');
  });

  it('computes replace, remove (with double-space cleanup), and insert_after edits', () => {
    const text = 'This is very very good';
    const removeEdit = computeEditForSuggestion(
      text,
      makeLint({ start: 13, end: 17, problemText: 'very' }),
      { kind: 'remove', replacementText: '', label: 'Remove "very"' }
    );
    expect(
      text.slice(0, removeEdit.start) + removeEdit.replacement + text.slice(removeEdit.end)
    ).toBe('This is very good');

    const insertText = 'Hello world';
    const insertEdit = computeEditForSuggestion(
      insertText,
      makeLint({ start: 0, end: 5, problemText: 'Hello' }),
      { kind: 'insert_after', replacementText: ',', label: 'Insert ","' }
    );
    expect(
      insertText.slice(0, insertEdit.start) +
        insertEdit.replacement +
        insertText.slice(insertEdit.end)
    ).toBe('Hello, world');
  });

  it('applies edits to textarea and dispatches input/change events', () => {
    const ta = document.createElement('textarea');
    ta.value = 'I has a typo.';
    document.body.appendChild(ta);

    const onInput = vi.fn();
    ta.addEventListener('input', onInput);

    const ok = applyTextEdit(ta, 2, 5, 'have');
    expect(ok).toBe(true);
    expect(ta.value).toBe('I have a typo.');
    expect(onInput).toHaveBeenCalledTimes(1);

    ta.remove();
  });

  it('applies edits inside contenteditable DOM ranges accurately', () => {
    const div = document.createElement('div');
    div.setAttribute('contenteditable', 'true');
    div.innerHTML = '<p>This sentance works.</p>';
    document.body.appendChild(div);

    const ok = applyTextEdit(div, 5, 13, 'sentence');
    expect(ok).toBe(true);
    expect(extractFieldText(div).text).toBe('This sentence works.');

    div.remove();
  });

  it('extracts surrounding sentence context cleanly', () => {
    const text = 'First sentence. This are broken grammar! Third sentence.';
    const ctx = extractSentenceContext(text, 21, 24);
    expect(ctx.sentence).toBe('This are broken grammar!');
    expect(text.slice(ctx.sentenceStart, ctx.sentenceEnd)).toBe('This are broken grammar!');
  });
});
