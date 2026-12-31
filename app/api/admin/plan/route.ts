import { NextResponse } from "next/server";
import { adminGuard, adminUsername } from "@/lib/admin-auth";
import { PLAN_STEPS, planSteps } from "@/lib/growth-plan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Saves one step of the plan on /admin/analytics: { id, done, note }. Returns every step. */
export async function POST(req: Request) {
  const admin = await adminGuard(req);
  if (admin instanceof NextResponse) return admin;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || !PLAN_STEPS.some((s) => s.id === body.id) || typeof body.done !== "boolean" || typeof body.note !== "string") {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }
  const now = new Date().toISOString();
  const { error } = await admin.from("plan_steps").upsert({
    step_id: body.id,
    done_at: body.done ? now : null,
    note: body.note.trim().slice(0, 1000) || null,
    updated_by: (await adminUsername(admin, req)) || null,
    updated_at: now,
  });
  const steps = error ? null : await planSteps(admin);
  if (!steps) {
    if (error) console.error("plan step save failed:", error.code, error.message);
    return NextResponse.json({ error: "Couldn't save that. Try again." }, { status: 500 });
  }
  return NextResponse.json({ steps });
}
