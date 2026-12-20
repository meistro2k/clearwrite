/**
 * Origins already pre-declared in manifest.json `host_permissions`.
 * Custom HTTPS/HTTP endpoints outside this list are requested on demand
 * via `optional_host_permissions` only when the user configures them.
 */
export const BUILT_IN_HOST_PATTERNS: ReadonlySet<string> = new Set([
  'https://api.openai.com/*',
  'https://generativelanguage.googleapis.com/*',
  'https://api.anthropic.com/*',
  'http://localhost/*',
  'http://127.0.0.1/*',
]);

/**
 * Converts a user-entered endpoint URL into a valid Chrome match pattern
 * (`<scheme>://<hostname>/*`), stripping ports and paths as Chrome requires.
 * Returns null for invalid URLs or non-HTTP(S) schemes.
 */
export function getOriginPattern(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (!parsed.hostname) {
      return null;
    }
    return `${parsed.protocol}//${parsed.hostname}/*`;
  } catch {
    return null;
  }
}

export function isBuiltInHostPermission(pattern: string): boolean {
  return BUILT_IN_HOST_PATTERNS.has(pattern);
}

/**
 * Requests runtime host permission for a custom BYOK endpoint origin.
 * Must be called directly from a user gesture (click/submit) in an extension page.
 */
export async function requestCustomEndpointPermission(
  rawUrl: string
): Promise<{ granted: boolean; pattern: string | null; error?: string }> {
  const pattern = getOriginPattern(rawUrl);
  if (!pattern) {
    return {
      granted: false,
      pattern: null,
      error: 'Enter a valid http:// or https:// base URL.',
    };
  }

  if (isBuiltInHostPermission(pattern)) {
    return { granted: true, pattern };
  }

  if (typeof chrome === 'undefined' || !chrome.permissions?.request) {
    // Non-extension dev preview or test environment
    return { granted: true, pattern };
  }

  try {
    const granted = await chrome.permissions.request({ origins: [pattern] });
    if (!granted) {
      return {
        granted: false,
        pattern,
        error: `Permission denied for ${pattern}. Chrome requires host access to call custom endpoints from the extension.`,
      };
    }
    return { granted: true, pattern };
  } catch (err) {
    return {
      granted: false,
      pattern,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
