/**
 * What a click on the public website was, for Google Analytics ("What people
 * click" in the Bridal Team weekly report). Google only counts links that leave
 * the site by itself.
 *
 * Never on signed-in pages, invites, RSVPs or couples' own sites: button and
 * link words there can be people's names. An allowlist, so a new private
 * section is left out unless someone adds it here.
 */
const PUBLIC_SECTIONS = new Set([
  "", "about", "biz", "blog", "contact", "for-vendors", "guides", "inspiration", "planner", "pricing",
  "real-weddings", "v", "vendors", "wedding-budget-calculator", "wedding-checklist", "wedding-rsvp",
  "wedding-seating-chart", "wedding-website",
]);

export function isPublicPage(pathname: string): boolean {
  return PUBLIC_SECTIONS.has(pathname.split("/")[1] ?? "");
}

/** Tidied and shortened, or null when empty or holding an email address or phone number. Also run on the server. */
export function cleanLabel(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const label = value.replace(/\s+/g, " ").trim().slice(0, 60);
  return !label || label.includes("@") || /\d[\d\s().-]{6,}\d/.test(label) ? null : label;
}

/** The words on a clicked link or button, or null when there's nothing safe to say. */
export function clickLabel(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) return null;
  const el = target.closest("a, button");
  if (!el) return null;
  const href = el.getAttribute("href") ?? "";
  if (href.startsWith("mailto:")) return "Email link";
  if (href.startsWith("tel:")) return "Phone link";
  const words = el.getAttribute("aria-label") || el.textContent || el.querySelector("img")?.getAttribute("alt") || "";
  return cleanLabel(words);
}
