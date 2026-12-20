import { describe, expect, it } from 'vitest';
import {
  OVERLAY_ROOT_ID,
  resolveEligibleField,
  SpellcheckGuard,
} from '../src/content/field-detector';

describe('resolveEligibleField', () => {
  it('accepts standard textareas and text inputs', () => {
    const ta = document.createElement('textarea');
    const input = document.createElement('input');
    input.type = 'text';
    const implicitInput = document.createElement('input');

    expect(resolveEligibleField(ta)).toBe(ta);
    expect(resolveEligibleField(input)).toBe(input);
    expect(resolveEligibleField(implicitInput)).toBe(implicitInput);
  });

  it('resolves nested contenteditable children to the outermost editable root', () => {
    const root = document.createElement('div');
    root.setAttribute('contenteditable', 'true');
    const p = document.createElement('p');
    const span = document.createElement('span');
    p.appendChild(span);
    root.appendChild(p);
    document.body.appendChild(root);

    // jsdom does not auto-propagate isContentEditable; set attribute on root
    Object.defineProperty(root, 'isContentEditable', { value: true });
    Object.defineProperty(p, 'isContentEditable', { value: true });
    Object.defineProperty(span, 'isContentEditable', { value: true });

    expect(resolveEligibleField(span)).toBe(root);
    root.remove();
  });

  it('excludes passwords, emails, search, credit cards, OTP boxes, and readonly fields', () => {
    const pwd = document.createElement('input');
    pwd.type = 'password';

    const email = document.createElement('input');
    email.type = 'email';

    const search = document.createElement('input');
    search.type = 'search';

    const cc = document.createElement('input');
    cc.type = 'text';
    cc.setAttribute('autocomplete', 'cc-number');

    const otp = document.createElement('input');
    otp.type = 'text';
    otp.maxLength = 6;

    const ro = document.createElement('textarea');
    ro.readOnly = true;

    const apiKey = document.createElement('input');
    apiKey.type = 'text';
    apiKey.name = 'openai_api_key';

    expect(resolveEligibleField(pwd)).toBeNull();
    expect(resolveEligibleField(email)).toBeNull();
    expect(resolveEligibleField(search)).toBeNull();
    expect(resolveEligibleField(cc)).toBeNull();
    expect(resolveEligibleField(otp)).toBeNull();
    expect(resolveEligibleField(ro)).toBeNull();
    expect(resolveEligibleField(apiKey)).toBeNull();
  });

  it('excludes Monaco, CodeMirror, Ace, code blocks, and ClearWrite overlay elements', () => {
    const monaco = document.createElement('div');
    monaco.className = 'monaco-editor';
    const monacoTa = document.createElement('textarea');
    monaco.appendChild(monacoTa);

    const cm = document.createElement('div');
    cm.className = 'cm-editor';
    const cmEditable = document.createElement('div');
    cmEditable.setAttribute('contenteditable', 'true');
    cm.appendChild(cmEditable);

    const overlay = document.createElement('div');
    overlay.id = OVERLAY_ROOT_ID;
    const overlayInput = document.createElement('input');
    overlay.appendChild(overlayInput);

    expect(resolveEligibleField(monacoTa)).toBeNull();
    expect(resolveEligibleField(cmEditable)).toBeNull();
    expect(resolveEligibleField(overlayInput)).toBeNull();
  });
});

describe('SpellcheckGuard', () => {
  it('suppresses native spellcheck and restores exact original value', () => {
    const guard = new SpellcheckGuard();

    const taNoAttr = document.createElement('textarea');
    const taTrue = document.createElement('textarea');
    taTrue.setAttribute('spellcheck', 'true');

    guard.apply(taNoAttr, true);
    guard.apply(taTrue, true);
    expect(taNoAttr.getAttribute('spellcheck')).toBe('false');
    expect(taTrue.getAttribute('spellcheck')).toBe('false');

    guard.restoreAll();
    expect(taNoAttr.hasAttribute('spellcheck')).toBe(false);
    expect(taTrue.getAttribute('spellcheck')).toBe('true');
  });
});
