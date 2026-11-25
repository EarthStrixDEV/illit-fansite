const PLACEHOLDER_ORIGIN = "http://safe-redirect.invalid";
const MAX_LENGTH = 2048;

// Control characters (the URL parser silently drops tab/CR/LF) and backslashes (browsers read `\` as `/`).
const UNSAFE_CHARS = /[\u0000-\u001f\u007f\\]/;

/**
 * A same-origin relative path that is safe to hand to `redirect()` / `router.push()`, or `fallback`.
 * Takes the raw `redirectTo` query value; a repeated key (string[]) uses its first value.
 */
export function safeRedirect(
  value: string | string[] | undefined,
  fallback = "/",
): string {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (typeof candidate !== "string") return fallback;
  if (candidate.length === 0 || candidate.length > MAX_LENGTH) return fallback;
  // One leading slash only: `//host` is protocol-relative.
  if (!candidate.startsWith("/") || candidate.startsWith("//")) return fallback;
  if (UNSAFE_CHARS.test(candidate)) return fallback;

  // Dot segments collapse in the browser (`/a/..//evil.com` becomes `//evil.com`), so judge the resolved URL.
  let resolved: URL;
  try {
    resolved = new URL(candidate, PLACEHOLDER_ORIGIN);
  } catch {
    return fallback;
  }
  if (resolved.origin !== PLACEHOLDER_ORIGIN) return fallback;
  if (resolved.pathname.startsWith("//")) return fallback;

  return candidate;
}
