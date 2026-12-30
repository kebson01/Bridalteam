import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAll } from "@/lib/supabase/fetch-all";

/**
 * Does the homepage work? Visits to it, visits where someone picked a wedding
 * date, and visits where someone tapped "Save your timeline". Counted per
 * visit, so changing the date five times is still one.
 */
export interface HomeStats {
  visits: number;
  picked: number;
  /** Tapped "See what's first" with no date, so the page guessed one. */
  guessed: number;
  saved: number;
}

/** When these counts went live. Earlier homepage visits had nothing to count, and would water down the shares. */
export const HOME_COUNTS_SINCE = "2026-12-30T17:00:00.000Z";

const countVisits = (rows: { visit_id: string | null }[]) =>
  new Set(rows.map((r) => r.visit_id).filter(Boolean)).size + rows.filter((r) => !r.visit_id).length;

/** Null when any number can't be read: a zero that means "failed" would mislead. */
export async function homeStats(admin: SupabaseClient, days: number, now = Date.now()): Promise<HomeStats | null> {
  const start = new Date(now - days * 86_400_000).toISOString();
  const since = start > HOME_COUNTS_SINCE ? start : HOME_COUNTS_SINCE;
  const visits = (name: string) =>
    fetchAll<{ visit_id: string | null }>((from, to) =>
      admin.from("page_events").select("visit_id").eq("name", name).eq("path", "/").gte("created_at", since).order("id").range(from, to),
    );
  const [home, picked, guessed, saved] = await Promise.all([
    visits("page_view"),
    visits("date_picked"),
    visits("date_guessed"),
    visits("timeline_save"),
  ]);
  const failed = [home, picked, guessed, saved].find((r) => r.error);
  if (failed) {
    console.error("home stats failed:", failed.error?.code, failed.error?.message);
    return null;
  }
  return {
    visits: countVisits(home.data),
    picked: countVisits(picked.data),
    guessed: countVisits(guessed.data),
    saved: countVisits(saved.data),
  };
}
