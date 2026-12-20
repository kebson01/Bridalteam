import type { SupabaseClient } from "@supabase/supabase-js";
import { sendEmail } from "@/lib/email";
import { maskEmail } from "@/lib/listing-match";
import { readOutreachConfig } from "@/lib/outreach/config";
import { claimToken, claimUrl, tokenHash } from "@/lib/outreach/tokens";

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
 */
export type ClaimLinkSource = "onboarding" | "listing_page";

export type ClaimLinkResult = { error: string | null; sentTo: string | null };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Emails a claim link for a listing to that listing's own contact address.
 *
 * The inbox is the credential: the link goes only to the address already on
 * the listing, never to the person asking, so asking for someone else's
 * listing just sends its owner an email they can ignore. Limited to once a day
 * per listing, never to an address that unsubscribed from our emails, and
 * (from the public page) to PUBLIC_DAILY_CAP sends a day overall.
 */
export async function sendListingClaimLink(
  admin: SupabaseClient | null,
  orgId: string,
  { requestedBy, source }: { requestedBy: string | null; source: ClaimLinkSource },
): Promise<ClaimLinkResult> {
  const { config } = readOutreachConfig();
  if (!admin || config.secret.length < 32) {
    return { error: "We can't send claim links right now. Please contact us and we'll sort it out.", sentTo: null };
  }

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

  const { count: suppressed } = await admin.from("outreach_suppressions").select("email", { count: "exact", head: true }).eq("email", email);
  if (suppressed) {
    return { error: `${sentTo} has opted out of our emails, so we can't send the link there. Contact us and we'll help you claim it.`, sentTo: null };
  }

  const since = new Date(Date.now() - DAY_MS).toISOString();
  const { count: recent } = await admin.from("outreach_events").select("id", { count: "exact", head: true }).eq("org_id", orgId).eq("kind", "claim_link_sent").gte("created_at", since);
  if (recent) return { error: null, sentTo }; // already on its way; don't send it twice in a day

  if (source === "listing_page") {
    const { count: today, error: capErr } = await admin
      .from("outreach_events")
      .select("id", { count: "exact", head: true })
      .eq("kind", "claim_link_sent")
      .eq("detail->>source", "listing_page")
      .gte("created_at", since);
    // Fails closed: this path mails strangers, so an unknown count is not a yes.
    if (capErr || (today ?? 0) >= PUBLIC_DAILY_CAP) {
      if (capErr) console.error("sendListingClaimLink: cap check failed:", capErr.code, capErr.message);
      return { error: "We can't send claim links right now. Please contact us and we'll sort it out.", sentTo: null };
    }
  }

  const now = Date.now();
  const expiresAt = new Date(Math.max(new Date(claim.expires_at as string).getTime(), now + CLAIM_LINK_DAYS * DAY_MS)).toISOString();
  const { error: claimErr } = await admin
    .from("vendor_claims")
    .update({ token_hash: tokenHash(claimToken(config.secret, orgId)), expires_at: expiresAt })
    .eq("id", claim.id)
    .is("claimed_at", null);
  if (claimErr) {
    console.error("sendListingClaimLink: claim update failed:", claimErr.code, claimErr.message);
    return { error: "We couldn't prepare the claim link. Please try again.", sentTo: null };
  }

  const { data: profile } = await admin.from("vendor_profiles").select("business_name").eq("org_id", orgId).maybeSingle();
  const name = (profile?.business_name as string | undefined) ?? "your business";
  const url = claimUrl(config.secret, orgId);

  const intro =
    source === "onboarding"
      ? `<p>Someone setting up a vendor account on Bridal Team asked for the link to claim <strong>${esc(name)}</strong>'s page. ` +
        `It comes to this address because it's the contact address on the listing.</p>`
      : `<p>A request was made on <strong>${esc(name)}</strong>'s Bridal Team page for the link to claim it. ` +
        `It comes to this address because it's the contact address on the listing.</p>`;
  const how =
    source === "onboarding"
      ? `<p>Open it while signed in to the account you just created. The link works for ${CLAIM_LINK_DAYS} days.</p>`
      : `<p>Claiming is free and needs no card. The link walks you through creating an account, then lets you correct your details and add a description and photos. It works for ${CLAIM_LINK_DAYS} days.</p>`;

  const result = await sendEmail({
    to: email,
    subject: `Your link to claim ${name} on Bridal Team`,
    html:
      intro +
      `<p><a href="${esc(url)}">Claim ${esc(name)}'s page</a></p>` +
      how +
      `<p>If you didn't ask for this, you can ignore this email; nothing changes unless the link is used.</p>`,
  });
  if (!result.sent) return { error: "We couldn't send the email just now. Please try again in a few minutes.", sentTo: null };

  await admin.from("outreach_events").insert({ org_id: orgId, email, kind: "claim_link_sent", detail: { requested_by: requestedBy, source } });
  return { error: null, sentTo };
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
