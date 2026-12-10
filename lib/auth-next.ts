/**
 * Where it is safe to send someone after signing in: a path on this site and
 * nothing else.
 *
 * `startsWith("/") && !startsWith("//")` is not enough. Browsers treat a
 * backslash like a slash, so "/\\evil.com" resolves to https://evil.com/, and
 * a control character can be stripped before the browser reads the URL. Only
 * "/" followed by something that isn't "/" or "\\" (or "/" alone), with no
 * backslashes or control characters anywhere, is accepted.
 */
export function safeNext(raw: string | null | undefined, fallback: string): string {
  if (!raw) return fallback;
  if (!/^\/(?![/\\])/.test(raw)) return fallback;
  if (/[\\\u0000-\u001f\u007f]/.test(raw)) return fallback;
  return raw;
}

/**
 * Where to send the user after verifying: `next`, else the `next` carried
 * inside `redirect_to`, else /onboarding. Only ever a path on our own site.
 */
export function resolveNext(params: URLSearchParams): string {
  let requested = params.get("next");
  if (!requested) {
    const redirectTo = params.get("redirect_to");
    if (redirectTo) {
      try {
        requested = new URL(redirectTo, "https://placeholder.invalid").searchParams.get("next");
      } catch {
        requested = null;
      }
    }
  }
  return safeNext(requested, "/onboarding");
}

/** The login page for an auth error, keeping the destination so a claim or invite isn't lost. */
export function loginErrorPath(kind: string, next: string | null | undefined): string {
  const dest = safeNext(next, "");
  return `/auth/login?error=${encodeURIComponent(kind)}${dest && dest !== "/onboarding" ? `&next=${encodeURIComponent(dest)}` : ""}`;
}
