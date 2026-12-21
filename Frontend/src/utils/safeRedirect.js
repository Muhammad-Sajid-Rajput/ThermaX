// Only same-origin absolute paths are valid post-auth redirect targets.
// A single leading slash is required: '//evil.example' is protocol-relative,
// '/\\evil' is treated as a host by some browsers, and absolute URLs or
// backslash tricks must never be honored from router state.
export function safeRedirectPath(candidate, fallback = '/dashboard') {
  if (typeof candidate !== 'string') return fallback;
  const value = candidate.trim();
  if (!value.startsWith('/') || value.startsWith('//')) return fallback;
  if (value.includes('\\')) return fallback;
  for (const ch of value) {
    const code = ch.charCodeAt(0);
    if (code < 32 || code === 127) return fallback;
  }
  return value;
}
