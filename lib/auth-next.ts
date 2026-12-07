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
  return requested && requested.startsWith("/") && !requested.startsWith("//")
    ? requested
    : "/onboarding";
}
