import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Visits and sign-ups split by couples and vendors, channel and article, from
 * public.growth_signals(). The plan on /admin/analytics uses it as proof
 * (lib/growth-plan.ts).
 */
interface Audience {
  period: "now" | "before";
  /** "couples" is everyone who never opened a vendor page, so it can include others. */
  who: "couples" | "vendors";
  visits: number;
  saw_signup: number;
  signups: number;
  one_page: number;
  secs: number;
}
interface Channel {
  channel: string;
  visits: number;
  signups: number;
  one_page: number;
  secs: number;
}
export interface GrowthSignals {
  days: number;
  counting_since: string | null;
  audiences: Audience[];
  channels: Channel[];
  articles: { visits: number; signups: number; one_page: number; secs: number };
}

export async function growthSignals(admin: SupabaseClient, days: number): Promise<GrowthSignals | null> {
  const { data, error } = await admin.rpc("growth_signals", { p_days: days });
  if (error || !data) {
    console.error("growth_signals failed:", error?.code, error?.message);
    return null;
  }
  return data as GrowthSignals;
}
