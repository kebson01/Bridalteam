import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sendEmail } from "@/lib/email";
import { maskEmail } from "@/lib/listing-match";
import { readOutreachConfig } from "@/lib/outreach/config";
import { SITE_URL } from "@/lib/site";
import { claimToken, tokenHash } from "@/lib/outreach/tokens";

const DAY_MS = 86_400_000;
/** A link sent from here works for this long (never shortening a longer window). */
export const CLAIM_LINK_DAYS = 30;

/**
 * Most claim links a public listing page may send across ALL listings in 24
 * hours. Anyone can press the button without an account, and each press mails
 * a business that may never have heard of us, so a bot walking the directory
 * must not be able to turn it into a mass mailing. Real use is a few a week.
 */
export const PUBLIC_DAILY_CAP = 40;

/**
 * Where the request came from. Changes the email's wording, and lets the
 * public page's daily cap count only its own sends.
 *  - onboarding:   a signed-in vendor whose login address differs from the
 *                  listing's (lib/listing-match.ts).
 *  - listing_page: the "Is this your business?" button on /v/[id], possibly
 *                  signed out.
 *  - expired_link: "Send me a new link" on an expired /claim/[token] page.
 *  - work_email:   an address at the listing's own domain (lib/claim-request.ts).
 *  - admin:        a claim request an admin approved.
 */
export type ClaimLinkSource = "onboarding" | "listing_page" | "expired_link" | "work_email" | "admin";

/** Sources anyone can trigger without an account. They share PUBLIC_DAILY_CAP. */
const PUBLIC_SOURCES: ClaimLinkSource[] = ["listing_page", "expired_link", "work_email"];

export type ClaimLinkResult = { error: string | null; sentTo: string | null };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** True when the address asked never to hear from us (or can't be mailed). An unknown answer counts as yes. */
export async function isSuppressed(admin: SupabaseClient, email: string): Promise<boolean> {
  const { count, error } = await admin.from("outreach_suppressions").select("email", { count: "exact", head: true }).eq("email", email);
  if (error) console.error("suppression check failed:", error.code, error.message);
  return Boolean(error) || (count ?? 0) > 0;
}

/** Whether this listing had a claim link in the last day. */
export async function linkSentToday(admin: SupabaseClient, orgId: string): Promise<boolean> {
  const since = new Date(Date.now() - DAY_MS).toISOString();
  const { count, error } = await admin.from("outreach_events").select("id", { count: "exact", head: true }).eq("org_id", orgId).eq("kind", "claim_link_sent").gte("created_at", since);
  if (error) console.error("claim link daily check failed:", error.code, error.message);
  return Boolean(error) || (count ?? 0) > 0;
}

/** Whether the public pages have used up today's sends. Fails closed: they mail strangers, so an unknown count is not a yes. */
export async function publicCapReached(admin: SupabaseClient): Promise<boolean> {
  const since = new Date(Date.now() - DAY_MS).toISOString();
  const { count, error } = await admin
    .from("outreach_events")
    .select("id", { count: "exact", head: true })
    .eq("kind", "claim_link_sent")
    .in("detail->>source", PUBLIC_SOURCES)
    .gte("created_at", since);
  if (error) console.error("claim link cap check failed:", error.code, error.message);
  return Boolean(error) || (count ?? 0) >= PUBLIC_DAILY_CAP;
}

function emailWording(source: ClaimLinkSource, name: string): { intro: string; how: string } {
  const page = `<strong>${esc(name)}</strong>'s`;
  const claiming =
    `<p>Claiming is free and needs no card. The link walks you through creating an account, then lets you correct your details ` +
    `and add a description and photos. It works for ${CLAIM_LINK_DAYS} days.</p>`;
  const onFile = "It comes to this address because it's the contact address on the listing.";
  switch (source) {
    case "onboarding":
      return {
        intro: `<p>Someone setting up a vendor account on Bridal Team asked for the link to claim ${page} page. ${onFile}</p>`,
        how: `<p>Open it while signed in to the account you just created. The link works for ${CLAIM_LINK_DAYS} days.</p>`,
      };
    case "work_email":
      return {
        intro: `<p>Someone gave this address on ${page} Bridal Team page and asked to claim it. It comes to you because the address is at the business's own website.</p>`,
        how: claiming,
      };
    case "admin":
      return { intro: `<p>Thank you for asking to claim ${page} page on Bridal Team. We've checked your request, and here is your link.</p>`, how: claiming };
    case "expired_link":
      return { intro: `<p>Your earlier link to claim ${page} Bridal Team page had expired, so here is a new one. ${onFile}</p>`, how: claiming };
    default:
      return { intro: `<p>A request was made on ${page} Bridal Team page for the link to claim it. ${onFile}</p>`, how: claiming };
  }
}

/**
 * Makes a working claim link and emails it to `to`. Callers decide first that
 * `to` may have it: whoever opens the link can take the listing.
 *
 * The campaign's link is derived, so every email to a listing carries the same
 * URL. That is right while it works, but renewing it once expired would also
 * revive every old forwarded copy. So an expired link, and any link going to an
 * address other than the one on file, gets a new random token, which replaces
 * the old one.
 */
export async function deliverClaimLink(
  admin: SupabaseClient,
  { claim, orgId, to, requestedBy, source }: {
    claim: { id: string; expires_at: string };
    orgId: string;
    to: string;
    requestedBy: string | null;
    source: ClaimLinkSource;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { config } = readOutreachConfig();
  const now = Date.now();
  const currentEnd = new Date(claim.expires_at).getTime();
  const reuse = currentEnd > now && (source === "onboarding" || source === "listing_page");
  if (reuse && config.secret.length < 32) return { ok: false, error: "We can't send claim links right now. Please contact us and we'll sort it out." };
  const token = reuse ? claimToken(config.secret, orgId) : randomBytes(32).toString("base64url");
  const linkEnd = now + CLAIM_LINK_DAYS * DAY_MS;

  const { data: updated, error: claimErr } = await admin
    .from("vendor_claims")
    .update({ token_hash: tokenHash(token), expires_at: new Date(reuse ? Math.max(currentEnd, linkEnd) : linkEnd).toISOString() })
    .eq("id", claim.id)
    .is("claimed_at", null)
    .select("id")
    .maybeSingle();
  if (claimErr) {
    console.error("deliverClaimLink: claim update failed:", claimErr.code, claimErr.message);
    return { ok: false, error: "We couldn't prepare the claim link. Please try again." };
  }
  if (!updated) return { ok: false, error: "That listing has already been claimed." };

  const { data: profile } = await admin.from("vendor_profiles").select("business_name").eq("org_id", orgId).maybeSingle();
  const name = (profile?.business_name as string | undefined) ?? "your business";
  const { intro, how } = emailWording(source, name);
  const result = await sendEmail({
    to,
    subject: `Your link to claim ${name} on Bridal Team`,
    html:
      intro +
      `<p><a href="${esc(`${SITE_URL}/claim/${token}`)}">Claim ${esc(name)}'s page</a></p>` +
      how +
      `<p>If you didn't ask for this, you can ignore this email; nothing changes unless the link is used.</p>`,
  });
  if (!result.sent) return { ok: false, error: "We couldn't send the email just now. Please try again in a few minutes." };

  const { error: logErr } = await admin.from("outreach_events").insert({ org_id: orgId, email: to, kind: "claim_link_sent", detail: { requested_by: requestedBy, source } });
  if (logErr) console.error("deliverClaimLink: event log failed:", logErr.code, logErr.message);
  return { ok: true };
}

/**
 * Emails a claim link for a listing to that listing's own contact address.
 *
 * The inbox is the credential: the link goes only to the address already on
 * the listing, never to the person asking, so asking for someone else's
 * listing just sends its owner an email they can ignore. Limited to once a day
 * per listing, never to an address that unsubscribed from our emails, and
 * (from the public pages) to PUBLIC_DAILY_CAP sends a day overall.
 */
export async function sendListingClaimLink(
  admin: SupabaseClient | null,
  orgId: string,
  { requestedBy, source }: { requestedBy: string | null; source: "onboarding" | "listing_page" | "expired_link" },
): Promise<ClaimLinkResult> {
  const { config } = readOutreachConfig();
  const unavailable = { error: "We can't send claim links right now. Please contact us and we'll sort it out.", sentTo: null };
  if (!admin || config.secret.length < 32) return unavailable;

  const [{ data: claim }, { count: members }] = await Promise.all([
    admin.from("vendor_claims").select("id, contact_email, claimed_at, expires_at").eq("org_id", orgId).is("claimed_at", null).not("contact_email", "is", null).limit(1).maybeSingle(),
    admin.from("org_members").select("org_id", { count: "exact", head: true }).eq("org_id", orgId),
  ]);
  if (members) return { error: "That listing has already been claimed.", sentTo: null };
  if (!claim) {
    return { error: "We don't have an email address on file for this listing. Contact us and we'll help you claim it.", sentTo: null };
  }

  const email = String(claim.contact_email).trim().toLowerCase();
  const sentTo = maskEmail(email);
  if (await isSuppressed(admin, email)) {
    return { error: `${sentTo} has opted out of our emails, so we can't send the link there. Contact us and we'll help you claim it.`, sentTo: null };
  }
  if (await linkSentToday(admin, orgId)) return { error: null, sentTo }; // already on its way; don't send it twice in a day
  if (PUBLIC_SOURCES.includes(source) && (await publicCapReached(admin))) return unavailable;

  const result = await deliverClaimLink(admin, { claim: { id: claim.id as string, expires_at: claim.expires_at as string }, orgId, to: email, requestedBy, source });
  return result.ok ? { error: null, sentTo } : { error: result.error, sentTo: null };
}

/**
 * "Send me a new link" on an expired claim page. The new link goes to the
 * listing's address on file, not to whoever holds the old one.
 */
export async function resendExpiredClaimLink(admin: SupabaseClient | null, token: string): Promise<ClaimLinkResult> {
  if (!admin || !token) return { error: "We can't send claim links right now. Please contact us and we'll sort it out.", sentTo: null };
  const { data } = await admin.from("vendor_claims").select("org_id").eq("token_hash", tokenHash(token)).maybeSingle();
  if (!data) return { error: "That link has been replaced by a newer one. Please check your inbox for it.", sentTo: null };
  return sendListingClaimLink(admin, data.org_id as string, { requestedBy: null, source: "expired_link" });
}

/**
 * What an unclaimed listing's page offers its owner: whether a claim link can
 * be emailed, and to which (masked) address. Null when the listing has an
 * owner or was never set up to be claimed, so the page shows nothing.
 *
 * Needs the service-role client: neither table is readable by visitors.
 */
export async function getClaimOffer(
  admin: SupabaseClient | null,
  orgId: string,
): Promise<{ maskedEmail: string | null } | null> {
  if (!admin || !orgId) return null;
  const [{ data: claims, error }, { count: members, error: memberErr }] = await Promise.all([
    admin.from("vendor_claims").select("contact_email").eq("org_id", orgId).is("claimed_at", null),
    admin.from("org_members").select("org_id", { count: "exact", head: true }).eq("org_id", orgId),
  ]);
  if (error || memberErr) {
    console.error("getClaimOffer failed:", (error ?? memberErr)?.message);
    return null;
  }
  if (members || !claims?.length) return null;
  const email = claims.map((c) => c.contact_email as string | null).find((e) => e && e.trim());
  return { maskedEmail: email ? maskEmail(email) : null };
}
