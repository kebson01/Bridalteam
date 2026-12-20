"use server";

import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { sendListingClaimLink, type ClaimLinkResult } from "@/lib/claim-link";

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
