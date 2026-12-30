import { FOUNDING_VENDOR_NOTE } from "@/lib/outreach/config";
import type { SupabaseClient } from "@supabase/supabase-js";
import { deliverClaimLink, isSuppressed, linkSentToday, publicCapReached } from "@/lib/claim-link";
import { emailLayout, escapeHtml, sendEmail } from "@/lib/email";
import { isPlausibleEmail } from "@/lib/outreach/plan";
import { SITE_URL } from "@/lib/site";
import { checkWorkEmail, websiteDomain, type ReviewReason } from "@/lib/work-email";

/**
 * Claiming a listing with a work email instead of the address on file.
 *
 * An address at the listing's own website domain gets a claim link straight
 * away: receiving it proves the inbox, and the inbox proves the business.
 * Everything else is saved for an admin at /admin/claims. Nobody gets the page
 * by filling in the form; only the emailed link gives it.
 */

const DAY_MS = 86_400_000;
const VENDORS_EMAIL = "vendors@bridalteam.com";
/** Requests one listing may get in a day, and all listings together. */
export const REQUESTS_PER_LISTING = 3;
export const REQUESTS_PER_DAY = 60;

/** Where new requests and automatic claims are announced. */
const claimsInbox = () => process.env.VENDOR_CLAIMS_INBOX?.trim() || VENDORS_EMAIL;

/** The listing fields kept from before a claim, and put back if it's undone. */
export const SNAPSHOT_FIELDS = "business_name, category, city, region, website, phone, email, description";

export type ClaimRequestInput = { name: string; email: string; note: string };
export type ClaimRequestResult = { error: string | null; outcome: "sent" | "review" | null };

const fail = (error: string): ClaimRequestResult => ({ error, outcome: null });
const TROUBLE = `We couldn't save your request. Please try again, or email ${VENDORS_EMAIL}.`;

/** True when another listing, claimed or not, uses the same website domain. Unknown counts as true. */
async function sharedDomain(admin: SupabaseClient, orgId: string, domain: string): Promise<boolean> {
  // `domain` passed websiteDomain(), so it holds nothing special to LIKE.
  const { data, error } = await admin
    .from("vendor_profiles")
    .select("org_id, website")
    .ilike("website", `%${domain}%`)
    .neq("org_id", orgId)
    .limit(200);
  if (error) return true;
  return (data ?? []).some((p) => {
    const other = websiteDomain(p.website as string | null);
    return other === domain || Boolean(other?.endsWith(`.${domain}`));
  });
}

async function notify(subject: string, heading: string, body: string, replyTo?: string) {
  // Best effort: /admin/claims lists everything either way.
  await sendEmail({
    to: claimsInbox(),
    subject,
    replyTo,
    html: emailLayout(heading, body, { label: "Open claims", url: `${SITE_URL}/admin/claims` }),
  });
}

export async function submitClaimRequest(
  admin: SupabaseClient | null,
  orgId: string,
  input: ClaimRequestInput,
  requestedBy: string | null,
): Promise<ClaimRequestResult> {
  if (!admin) return fail(TROUBLE);
  const name = input.name.replace(/\s+/g, " ").trim();
  const email = input.email.trim().toLowerCase();
  const note = input.note.trim();
  if (name.length < 2 || name.length > 120) return fail("Please tell us your name.");
  if (!isPlausibleEmail(email)) return fail("That doesn't look like an email address.");
  if (note.length > 1000) return fail("Please keep the note under 1,000 characters.");

  const [{ data: profile, error: profileErr }, { data: claim, error: claimErr }, { count: members, error: memberErr }] = await Promise.all([
    admin.from("vendor_profiles").select(SNAPSHOT_FIELDS).eq("org_id", orgId).eq("status", "published").maybeSingle(),
    admin.from("vendor_claims").select("id, contact_email, expires_at").eq("org_id", orgId).is("claimed_at", null).limit(1).maybeSingle(),
    admin.from("org_members").select("org_id", { count: "exact", head: true }).eq("org_id", orgId),
  ]);
  if (profileErr || claimErr || memberErr) return fail(TROUBLE);
  if (!profile || !claim || members) return fail("That listing isn't available to claim. It may already have been claimed.");

  if (await isSuppressed(admin, email)) {
    return fail(`We can't email that address, because it opted out of our emails. Please use another, or email ${VENDORS_EMAIL}.`);
  }

  const since = new Date(Date.now() - DAY_MS).toISOString();
  const { data: earlier, error: earlierErr } = await admin
    .from("vendor_claim_requests")
    .select("email, status, created_at")
    .eq("org_id", orgId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (earlierErr) {
    console.error("claim request lookup failed:", earlierErr.code, earlierErr.message);
    return fail(TROUBLE);
  }
  const past = (earlier ?? []) as { email: string; status: string; created_at: string }[];
  const isRecent = (r: { created_at: string }) => new Date(r.created_at).getTime() >= Date.now() - DAY_MS;
  // Asking again changes nothing, so give the same answer.
  if (past.some((r) => r.email === email && r.status === "pending")) return { error: null, outcome: "review" };
  if (past.some((r) => r.email === email && r.status === "link_sent" && isRecent(r))) return { error: null, outcome: "sent" };

  const { count: today, error: todayErr } = await admin.from("vendor_claim_requests").select("id", { count: "exact", head: true }).gte("created_at", since);
  if (todayErr) return fail(TROUBLE);
  if (past.filter(isRecent).length >= REQUESTS_PER_LISTING || (today ?? 0) >= REQUESTS_PER_DAY) {
    return fail(`We've had a lot of requests today. Please try again tomorrow, or email ${VENDORS_EMAIL}.`);
  }

  // Why a person needs to look, if they do. Order matters only for the label.
  const check = checkWorkEmail(email, profile.website as string | null);
  let reason: ReviewReason | null = check.reason;
  if (!reason && past.some((r) => r.status === "reversed")) reason = "reversed_before";
  if (!reason && String(claim.contact_email ?? "").trim()) reason = "has_contact_email";
  if (!reason && check.domain && (await sharedDomain(admin, orgId, check.domain))) reason = "multiple_listings";
  if (!reason && (await linkSentToday(admin, orgId))) reason = "already_sent";
  if (!reason && (await publicCapReached(admin))) reason = "daily_cap";

  // Saved as pending first, so a failed send still reaches an admin.
  const { data: row, error: insertErr } = await admin
    .from("vendor_claim_requests")
    .insert({ org_id: orgId, name, email, note: note || null, review_reason: reason, requested_by: requestedBy, listing_before: profile })
    .select("id")
    .single();
  if (insertErr?.code === "23505") return { error: null, outcome: "review" }; // double click
  if (insertErr || !row) {
    console.error("claim request insert failed:", insertErr?.code, insertErr?.message);
    return fail(TROUBLE);
  }

  if (!reason) {
    const sent = await deliverClaimLink(admin, {
      claim: { id: claim.id as string, expires_at: claim.expires_at as string },
      orgId,
      to: email,
      requestedBy,
      source: "work_email",
    });
    const { error } = await admin
      .from("vendor_claim_requests")
      .update({ ...(sent.ok ? { status: "link_sent", auto: true } : { review_reason: "send_failed" }), updated_at: new Date().toISOString() })
      .eq("id", row.id);
    if (error) console.error("claim request update failed:", error.code, error.message);
    if (sent.ok) return { error: null, outcome: "sent" };
  }

  const business = String(profile.business_name);
  await notify(
    `Claim request to review: ${business}`,
    "A vendor asked to claim their page",
    `<p><b>${escapeHtml(name)}</b> (${escapeHtml(email)}) says <b>${escapeHtml(business)}</b> is their business. ` +
      `We couldn't confirm it automatically, so nothing has been sent to them.</p>`,
    email,
  );
  return { error: null, outcome: "review" };
}

/**
 * Starts a founding vendor's free year of Pro on the day they claim.
 *
 * The campaign grants Pro with its first email, so the listing can take
 * inquiries before anyone claims it, but the emails promise a year for
 * claiming. Without this, a vendor who claims two months later gets ten.
 */
async function startFoundingYear(admin: SupabaseClient, orgId: string): Promise<void> {
  const { error } = await admin
    .from("organizations")
    .update({ comp_expires_at: new Date(Date.now() + 365 * 864e5).toISOString() })
    .eq("id", orgId)
    .eq("comp_note", FOUNDING_VENDOR_NOTE);
  if (error) console.error("startFoundingYear failed:", error.code, error.message);
}

/**
 * Called after a listing is claimed: closes the request behind it and, when the
 * link went out without a person looking, tells the team so a wrong claim can
 * be undone. Never throws; the claim has already happened.
 */
export async function recordClaimCompleted(admin: SupabaseClient | null, orgId: string, userId: string): Promise<void> {
  if (!admin) return;
  await startFoundingYear(admin, orgId);
  try {
    const { data: request } = await admin
      .from("vendor_claim_requests")
      .select("id, name, email, auto, listing_before")
      .eq("org_id", orgId)
      .in("status", ["link_sent", "approved"])
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!request) return;
    const { data: closed, error } = await admin
      .from("vendor_claim_requests")
      .update({ status: "claimed", claimed_by: userId, updated_at: new Date().toISOString() })
      .eq("id", request.id)
      .in("status", ["link_sent", "approved"])
      .select("id")
      .maybeSingle();
    if (error || !closed) return;
    if (!request.auto) return;
    const business = String((request.listing_before as { business_name?: string } | null)?.business_name ?? "A listing");
    await notify(
      `Claimed automatically: ${business}`,
      "A listing was claimed without review",
      `<p><b>${escapeHtml(business)}</b> was claimed using ${escapeHtml(String(request.email))}, which is at the business's own website.</p>` +
        `<p>If that looks wrong, undo it from the claims page.</p>`,
    );
  } catch (err) {
    console.error("recordClaimCompleted failed:", err);
  }
}
