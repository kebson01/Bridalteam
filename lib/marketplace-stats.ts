import type { SupabaseClient } from "@supabase/supabase-js";
import { emptySearchQuery } from "@/lib/events";
import { fetchAll } from "@/lib/supabase/fetch-all";

/**
 * Both sides of the directory over a period: are couples reaching vendors, and
 * are vendors claiming their pages? Vendors pay once couples contact them, so
 * these sit together on /admin/analytics.
 */
export interface MarketplaceStats {
  contacts: { phone: number; email: number; website: number };
  inquiries: number;
  emptySearches: { query: string; count: number }[];
  emptySearchTotal: number;
  claimsOpened: number;
  claimLinksSent: number;
  claimsFinished: number;
}

const TOP_SEARCHES = 10;

/** Null when any number can't be read: a zero that means "failed" would mislead. */
export async function marketplaceStats(admin: SupabaseClient, days: number, now = Date.now()): Promise<MarketplaceStats | null> {
  const since = new Date(now - days * 86_400_000).toISOString();
  const events = (name: string) => admin.from("page_events").select("id", { count: "exact", head: true }).eq("name", name).gte("created_at", since);
  const [phone, email, website, opened, links, finished, inquiries, searches] = await Promise.all([
    events("contact_phone"),
    events("contact_email"),
    events("contact_website"),
    events("claim_open"),
    admin.from("outreach_events").select("id", { count: "exact", head: true }).eq("kind", "claim_link_sent").gte("created_at", since),
    admin.from("vendor_claims").select("id", { count: "exact", head: true }).gte("claimed_at", since),
    admin.from("vendor_inquiries").select("id", { count: "exact", head: true }).gte("created_at", since),
    fetchAll<{ path: string | null }>((from, to) =>
      admin.from("page_events").select("path").eq("name", "search_empty").gte("created_at", since).order("id").range(from, to),
    ),
  ]);
  const failed = [phone, email, website, opened, links, finished, inquiries, searches].find((r) => r.error);
  if (failed) {
    console.error("marketplace stats failed:", failed.error?.code, failed.error?.message);
    return null;
  }
  const byQuery = new Map<string, number>();
  for (const r of searches.data) {
    const q = emptySearchQuery(r.path);
    if (q) byQuery.set(q, (byQuery.get(q) ?? 0) + 1);
  }
  return {
    contacts: { phone: phone.count ?? 0, email: email.count ?? 0, website: website.count ?? 0 },
    inquiries: inquiries.count ?? 0,
    emptySearches: [...byQuery]
      .map(([query, count]) => ({ query, count }))
      .sort((a, b) => b.count - a.count || a.query.localeCompare(b.query))
      .slice(0, TOP_SEARCHES),
    emptySearchTotal: searches.data.length,
    claimsOpened: opened.count ?? 0,
    claimLinksSent: links.count ?? 0,
    claimsFinished: finished.count ?? 0,
  };
}
