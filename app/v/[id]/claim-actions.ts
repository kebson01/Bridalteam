"use server";

import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { sendListingClaimLink, type ClaimLinkResult } from "@/lib/claim-link";
import { submitClaimRequest, type ClaimRequestResult } from "@/lib/claim-request";

export type ListingClaimState = ClaimLinkResult;

/**
 * The "Is this your business? Claim it" button on an unclaimed listing page.
 *
 * Works signed out: the vendor most likely to press it has just arrived from
 * our outreach email or a search result and has no account yet. That is safe
 * because the link goes only to the contact address already on the listing,
 * never to the person pressing the button (lib/claim-link.ts).
 *
 * The listing id is bound by the page at render time, not read from the form.
 * The `website` field is a honeypot: hidden from people, filled in by bots.
 */
export async function requestListingClaimLink(
  orgId: string,
  _prev: ListingClaimState,
  formData: FormData,
): Promise<ListingClaimState> {
  if (!orgId) return { error: "Missing listing.", sentTo: null };
  if (String(formData.get("website") ?? "").trim()) return { error: null, sentTo: "the address on file" };

  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return sendListingClaimLink(supabaseAdmin(), orgId, { requestedBy: user?.id ?? null, source: "listing_page" });
}

export type WorkEmailClaimState = ClaimRequestResult;

/**
 * "Claim it" for someone who can't use the address on file, or when there is
 * none. An address at the listing's own website gets a link; anything else
 * waits for an admin (lib/claim-request.ts). Works signed out, like the above.
 */
export async function requestClaimByWorkEmail(
  orgId: string,
  _prev: WorkEmailClaimState,
  formData: FormData,
): Promise<WorkEmailClaimState> {
  if (!/^[0-9a-f-]{36}$/i.test(String(orgId))) return { error: "Missing listing.", outcome: null };
  if (String(formData.get("website") ?? "").trim()) return { error: null, outcome: "review" };

  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const text = (key: string) => String(formData.get(key) ?? "").slice(0, 2000);
  return submitClaimRequest(supabaseAdmin(), orgId, { name: text("name"), email: text("email"), note: text("note") }, user?.id ?? null);
}
