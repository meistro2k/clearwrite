import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getOriginPattern,
  isBuiltInHostPermission,
  requestCustomEndpointPermission,
} from '../src/shared/permissions';

describe('permissions helper', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('normalizes HTTP/HTTPS endpoint URLs to port-free Chrome match patterns', () => {
    expect(getOriginPattern('http://localhost:11434/v1')).toBe('http://localhost/*');
    expect(getOriginPattern('https://openrouter.ai/api/v1')).toBe('https://openrouter.ai/*');
    expect(getOriginPattern('https://api.groq.com:443/openai/v1')).toBe('https://api.groq.com/*');
    expect(getOriginPattern('http://127.0.0.1:8080/v1')).toBe('http://127.0.0.1/*');
  });

  it('rejects invalid URLs and non-HTTP(S) schemes', () => {
    expect(getOriginPattern('')).toBeNull();
    expect(getOriginPattern('not-a-url')).toBeNull();
    expect(getOriginPattern('file:///etc/passwd')).toBeNull();
    expect(getOriginPattern('javascript:alert(1)')).toBeNull();
  });

  it('identifies pre-declared built-in host permissions accurately', () => {
    expect(isBuiltInHostPermission('https://api.openai.com/*')).toBe(true);
    expect(isBuiltInHostPermission('https://generativelanguage.googleapis.com/*')).toBe(true);
    expect(isBuiltInHostPermission('https://api.anthropic.com/*')).toBe(true);
    expect(isBuiltInHostPermission('http://localhost/*')).toBe(true);
    expect(isBuiltInHostPermission('http://127.0.0.1/*')).toBe(true);
    expect(isBuiltInHostPermission('https://openrouter.ai/*')).toBe(false);
    expect(isBuiltInHostPermission('https://*/*')).toBe(false);
  });

  it('requests runtime permission only for custom non-built-in origins', async () => {
    const requestMock = vi.fn().mockResolvedValue(true);
    vi.stubGlobal('chrome', { permissions: { request: requestMock } });

    const localRes = await requestCustomEndpointPermission('http://localhost:11434/v1');
    expect(localRes).toEqual({ granted: true, pattern: 'http://localhost/*' });
    expect(requestMock).not.toHaveBeenCalled();

    const customRes = await requestCustomEndpointPermission('https://openrouter.ai/api/v1');
    expect(customRes).toEqual({ granted: true, pattern: 'https://openrouter.ai/*' });
    expect(requestMock).toHaveBeenCalledWith({ origins: ['https://openrouter.ai/*'] });
  });

  it('returns an error when the user denies host permission for a custom endpoint', async () => {
    const requestMock = vi.fn().mockResolvedValue(false);
    vi.stubGlobal('chrome', { permissions: { request: requestMock } });

    const res = await requestCustomEndpointPermission('https://example.com/v1');
    expect(res.granted).toBe(false);
    expect(res.pattern).toBe('https://example.com/*');
    expect(res.error).toContain('Permission denied');
  });
});
