export const OVERLAY_ROOT_ID = 'clearwrite-shadow-host';

const ALLOWED_INPUT_TYPES = new Set(['', 'text']);

const SENSITIVE_AUTOCOMPLETE_RE =
  /\b(cc-|one-time-code|current-password|new-password|username|webauthn)\b/i;

const SENSITIVE_ATTR_RE =
  /(^|[\s_-])(password|passwd|passcode|pin|otp|totp|2fa|cvv|cvc|cardnumber|credit.?card|ssn|secret|api.?key|token)($|[\s_-])/i;

const CODE_EDITOR_SELECTOR = [
  '.monaco-editor',
  '.cm-editor',
  '.CodeMirror',
  '.ace_editor',
  '.prism-editor',
  '[data-testid="code-editor"]',
  '[role="code"]',
  'pre',
  'code',
].join(',');

/**
 * Resolves an event target to the outermost eligible editable root, or null if ineligible.
 */
export function resolveEligibleField(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof HTMLElement)) {
    return null;
  }

  // Never attach to elements inside our own Shadow DOM UI
  if (target.id === OVERLAY_ROOT_ID || target.closest(`#${OVERLAY_ROOT_ID}`)) {
    return null;
  }

  // Standard <textarea>
  if (target instanceof HTMLTextAreaElement) {
    return isStandardTextControlEligible(target) ? target : null;
  }

  // Standard <input>
  if (target instanceof HTMLInputElement) {
    const type = (target.getAttribute('type') ?? '').toLowerCase().trim();
    if (!ALLOWED_INPUT_TYPES.has(type)) {
      return null;
    }
    return isStandardTextControlEligible(target) ? target : null;
  }

  // Contenteditable element (walk up to outermost editable root)
  if (isEditableElement(target)) {
    let root: HTMLElement = target;
    while (root.parentElement && isEditableElement(root.parentElement)) {
      root = root.parentElement;
    }
    return isContentEditableEligible(root) ? root : null;
  }

  return null;
}

function isEditableElement(el: HTMLElement): boolean {
  if (el.isContentEditable) return true;
  const attr = el.getAttribute('contenteditable');
  if (attr === null) return false;
  const normalized = attr.toLowerCase().trim();
  return normalized === '' || normalized === 'true' || normalized === 'plaintext-only';
}

function hasSensitiveMetadata(el: HTMLElement): boolean {
  const autocomplete = el.getAttribute('autocomplete') ?? '';
  if (SENSITIVE_AUTOCOMPLETE_RE.test(autocomplete)) {
    return true;
  }

  const attrs = [
    el.getAttribute('name') ?? '',
    el.id ?? '',
    el.getAttribute('aria-label') ?? '',
    el.getAttribute('data-testid') ?? '',
  ];
  return attrs.some((val) => val.length > 0 && SENSITIVE_ATTR_RE.test(val));
}

function isInsideCodeEditor(el: HTMLElement): boolean {
  if (el.closest(CODE_EDITOR_SELECTOR)) {
    return true;
  }
  const role = (el.getAttribute('role') ?? '').toLowerCase();
  if (role === 'code' || role === 'searchbox') {
    return true;
  }
  const dataGramm = el.getAttribute('data-clearwrite');
  if (dataGramm === 'false') {
    return true;
  }
  return false;
}

function isStandardTextControlEligible(el: HTMLInputElement | HTMLTextAreaElement): boolean {
  if (el.disabled || el.readOnly) return false;
  if (el.getAttribute('aria-disabled') === 'true' || el.getAttribute('aria-readonly') === 'true') {
    return false;
  }
  if (el.maxLength > 0 && el.maxLength <= 6) {
    // Skip short PIN / verification code boxes
    return false;
  }
  if (hasSensitiveMetadata(el)) return false;
  if (isInsideCodeEditor(el)) return false;
  return true;
}

function isContentEditableEligible(el: HTMLElement): boolean {
  if (el.getAttribute('aria-disabled') === 'true' || el.getAttribute('aria-readonly') === 'true') {
    return false;
  }
  if (hasSensitiveMetadata(el)) return false;
  if (isInsideCodeEditor(el)) return false;
  return true;
}

/**
 * Suppresses native Chrome spellcheck while ClearWrite is active on a field,
 * and restores the exact original attribute value when detached or disabled.
 */
export class SpellcheckGuard {
  private originals = new WeakMap<HTMLElement, string | null>();
  private tracked = new Set<HTMLElement>();

  apply(el: HTMLElement, suppress: boolean): void {
    if (!suppress) {
      this.restore(el);
      return;
    }
    if (!this.originals.has(el)) {
      this.originals.set(el, el.getAttribute('spellcheck'));
    }
    this.tracked.add(el);
    el.setAttribute('spellcheck', 'false');
  }

  restore(el: HTMLElement): void {
    if (!this.originals.has(el)) return;
    const prev = this.originals.get(el);
    if (prev === null || prev === undefined) {
      el.removeAttribute('spellcheck');
    } else {
      el.setAttribute('spellcheck', prev);
    }
    this.originals.delete(el);
    this.tracked.delete(el);
  }

  restoreAll(): void {
    for (const el of Array.from(this.tracked)) {
      this.restore(el);
    }
  }
}
