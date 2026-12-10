import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Whether anyone has an account on this vendor listing (claimed it, or signed
 * up as it).
 *
 * Inquiries are only offered on these. Most listings were imported and never
 * claimed, and the free Pro promotion switches inquiries on for every listing,
 * so an unclaimed one used to show "Send an inquiry": the message went into an
 * inbox nobody can open, and its email (if the listing even had an address)
 * went to someone who had never heard of Bridal Team, or had asked us to stop
 * writing. Unclaimed listings still show their public phone, email and website.
 *
 * Needs the service-role client: org_members isn't readable by visitors.
 * Fails closed (false), so a lookup failure hides the form rather than
 * offering one that can't be delivered.
 */
export async function listingHasOwner(admin: SupabaseClient | null, orgId: string): Promise<boolean> {
  if (!admin || !orgId) return false;
  const { count, error } = await admin.from("org_members").select("org_id", { count: "exact", head: true }).eq("org_id", orgId);
  if (error) {
    console.error("listingHasOwner failed:", error.code, error.message);
    return false;
  }
  return (count ?? 0) > 0;
}

/** Login emails of a listing's owners, for notices that must reach a person who can act. */
export async function ownerEmails(admin: SupabaseClient, orgId: string): Promise<string[]> {
  const { data: members } = await admin.from("org_members").select("user_id").eq("org_id", orgId);
  const emails: string[] = [];
  for (const m of members ?? []) {
    const { data } = await admin.auth.admin.getUserById(m.user_id as string);
    if (data?.user?.email) emails.push(data.user.email);
  }
  return emails;
}
