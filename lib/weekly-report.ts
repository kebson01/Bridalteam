import type { SupabaseClient } from "@supabase/supabase-js";

/** One Monday-to-Sunday week, from public.weekly_report(). */
export interface WeekRow {
  week: string;
  visits: number;
  home_visits: number;
  picked: number;
  saved: number;
  /** Visits that moved the guest cost slider. */
  guest_cost: number;
  /** Couples who set up a wedding that week, and how many of those invited someone or came back a day or more later. */
  couples: number;
  couples_inviting: number;
  came_back: number;
  invites_sent: number;
  invites_joined: number;
}

export interface WeeklyReport {
  weeks: WeekRow[];
  sources: { source: string; visits: number; picked: number; signups: number }[];
  joined_roles: { role: string; count: number }[];
}

/** Null when it can't be read: zeros that mean "failed" would mislead. */
export async function weeklyReport(admin: SupabaseClient, weeks = 8): Promise<WeeklyReport | null> {
  const { data, error } = await admin.rpc("weekly_report", { p_weeks: weeks, p_tz: "America/New_York" });
  if (error || !data) {
    console.error("weekly_report failed:", error?.code, error?.message);
    return null;
  }
  return data as WeeklyReport;
}
