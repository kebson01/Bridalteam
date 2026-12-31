import { NextResponse } from "next/server";
import { adminGuard } from "@/lib/admin-auth";
import { clickStats } from "@/lib/click-stats";
import { growthSignals } from "@/lib/growth-advice";
import { planSteps } from "@/lib/growth-plan";
import { homeStats } from "@/lib/home-stats";
import { weeklyReport } from "@/lib/weekly-report";
import { marketplaceStats } from "@/lib/marketplace-stats";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DAYS = [1, 7, 30, 90, 365];

/**
 * Data for /admin/analytics: everything comes from public.analytics_summary()
 * (supabase/migrations/20261102120000_page_events_visits.sql), which does the
 * counting in the database and returns one JSON document.
 *
 *   ?days=1|7|30|90|365   window, default 30
 *   ?scope=public|all     website pages only (default), or website plus the signed-in app
 */
export async function GET(req: Request) {
  const admin = await adminGuard(req);
  if (admin instanceof NextResponse) return admin;

  const params = new URL(req.url).searchParams;
  const requested = Number.parseInt(params.get("days") ?? "30", 10);
  const days = DAYS.includes(requested) ? requested : 30;
  const scope = params.get("scope") === "all" ? "all" : "public";

  const [{ data, error }, marketplace, home, weekly, clicks, growth, plan] = await Promise.all([
    admin.rpc("analytics_summary", { p_days: days, p_scope: scope, p_tz: "America/New_York" }),
    marketplaceStats(admin, days),
    homeStats(admin, days),
    weeklyReport(admin),
    clickStats(admin, days),
    growthSignals(admin, 30), // the plan always reads the last 30 days
    planSteps(admin),
  ]);
  if (error) {
    console.error("analytics_summary failed:", error.code, error.message);
    return NextResponse.json({ error: "Couldn't load analytics." }, { status: 500 });
  }
  return NextResponse.json({ ...data, marketplace, home, weekly, clicks, growth, plan }, { headers: { "Cache-Control": "no-store" } });
}
