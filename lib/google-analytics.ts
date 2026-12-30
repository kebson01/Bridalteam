/**
 * The Google tag id from NEXT_PUBLIC_GOOGLE_TAG_ID, or undefined when Google
 * Analytics is off. Two shapes are accepted:
 *
 *   GTM-XXXXXXX   a Google Tag Manager / Google tag container (gtm.js). What
 *                 GA's "Install manually" screen hands out for a container.
 *                 Which tags fire (GA4 etc.) is configured in GTM, not here.
 *   G-XXXXXXXXXX  a bare GA4 measurement id (gtag.js), configured in code.
 *
 * Validated so a typo'd or pasted value can't be interpolated into the inline
 * snippet or the script URL. Inlined by Next at build time.
 */
export function parseGoogleTagId(raw: string | undefined): string | undefined {
  const id = raw?.trim().toUpperCase();
  return id && /^(G|GTM)-[A-Z0-9]{4,20}$/.test(id) ? id : undefined;
}

export const GOOGLE_TAG_ID = parseGoogleTagId(process.env.NEXT_PUBLIC_GOOGLE_TAG_ID);

/**
 * The Analytics property owned by accounts@bridalteam.com, where Tee's weekly
 * report lives. Sent every hit in addition to GOOGLE_TAG_ID, whose property
 * belongs to another Google account. Measurement ids are public, not secrets.
 * Only used when GOOGLE_TAG_ID is on, so dev and previews stay untracked.
 */
export const TEAM_MEASUREMENT_ID = "G-S0XXQ5PJW4";

export function isTagManagerId(id: string): boolean {
  return id.startsWith("GTM-");
}

/** The loader script for an id: gtm.js for a container, gtag.js for GA4. */
export function googleTagScriptUrl(id: string): string {
  const file = isTagManagerId(id) ? "gtm.js" : "gtag/js";
  return `https://www.googletagmanager.com/${file}?id=${id}`;
}

/** Hosts the tag loads from and reports to. Listed in the CSP when it's on. */
export const GA_SCRIPT_HOSTS = ["https://www.googletagmanager.com"];
export const GA_CONNECT_HOSTS = [
  "https://www.googletagmanager.com",
  "https://*.google-analytics.com",
  "https://*.analytics.google.com",
];

/**
 * GA4 events this site sends. Names are GA4's recommended ones, so they slot
 * into GA's built-in reports; mark them as key events (conversions) in GA ->
 * Admin -> Key events.
 *
 * Never put a name, email or other personal data in params: Google's terms
 * forbid it and the privacy policy says we send none.
 */
export type GaEvent =
  | { name: "sign_up"; params: { method: "email" } }
  | { name: "generate_lead"; params: { lead_source: "vendor_inquiry"; vendor_category?: string } }
  // Homepage steps. Never add the wedding date here.
  | { name: "date_picked"; params: Record<string, never> }
  | { name: "timeline_save"; params: Record<string, never> }
  | { name: "guest_cost"; params: Record<string, never> }
  /** A couple made invites: how many, never to whom. */
  | { name: "invite_sent"; params: { invites: number } }
  /** Someone joined a wedding from an invite, and as what (bridesmaid, partner...). */
  | { name: "invite_joined"; params: { invite_role: string } }
  /** A link or button on a public page (lib/site-click.ts). */
  | { name: "site_click"; params: { click_text: string } }
  /** A couple set up their wedding. */
  | { name: "couple_joined"; params: Record<string, never> };

/**
 * Sends a GA4 event if the Google tag is on the page. A no-op when it isn't:
 * no tag id configured, an /admin-excluded browser, or server-side. Beacon
 * transport so the hit survives the navigation that usually follows.
 */
export function gaEvent(event: GaEvent): void {
  if (typeof window === "undefined") return;
  const gtag = (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag;
  if (typeof gtag !== "function") return;
  try {
    gtag("event", event.name, { ...event.params, transport_type: "beacon" });
  } catch {
    // Analytics must never break the action it's counting.
  }
}
