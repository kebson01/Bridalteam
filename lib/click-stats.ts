import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAll } from "@/lib/supabase/fetch-all";

export interface ClickRow {
  label: string;
  /** Visits that clicked it, however many times. */
  visits: number;
}

/** When clicks started being recorded. */
export const CLICKS_SINCE_LABEL = "December 30, 2026";

/** The links and buttons people click most. Null when it can't be read. */
export async function clickStats(admin: SupabaseClient, days: number, now = Date.now()): Promise<ClickRow[] | null> {
  const since = new Date(now - days * 86_400_000).toISOString();
  const { data, error } = await fetchAll<{ label: string | null; visit_id: string | null }>((from, to) =>
    admin.from("page_events").select("label, visit_id").eq("name", "site_click").gte("created_at", since).order("id").range(from, to),
  );
  if (error) {
    console.error("click stats failed:", error.code, error.message);
    return null;
  }
  const seen = new Map<string, Set<string>>();
  data.forEach((r, i) => {
    if (!r.label) return;
    const visits = seen.get(r.label) ?? new Set<string>();
    visits.add(r.visit_id ?? `row-${i}`);
    seen.set(r.label, visits);
  });
  return [...seen].map(([label, v]) => ({ label, visits: v.size })).sort((a, b) => b.visits - a.visits).slice(0, 8);
}
