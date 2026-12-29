import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminGuard, adminUsername } from "@/lib/admin-auth";
import { deliverClaimLink, isSuppressed } from "@/lib/claim-link";
import { tokenHash } from "@/lib/outreach/tokens";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COLUMNS =
  "id, org_id, name, email, note, status, review_reason, auto, claimed_by, listing_before, reviewed_at, reviewed_by, created_at, updated_at";
const ID = /^[0-9a-f-]{36}$/i;

type Row = {
  id: string;
  org_id: string;
  name: string;
  email: string;
  note: string | null;
  status: "pending" | "link_sent" | "approved" | "declined" | "claimed" | "reversed";
  review_reason: string | null;
  auto: boolean;
  claimed_by: string | null;
  listing_before: Record<string, string | null> | null;
  created_at: string;
  updated_at: string;
};

const problem = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Everything waiting for a decision (oldest first), then the latest others. */
export async function GET(req: Request) {
  const admin = await adminGuard(req);
  if (admin instanceof NextResponse) return admin;

  const [pending, recent] = await Promise.all([
    admin.from("vendor_claim_requests").select(COLUMNS).eq("status", "pending").order("created_at").limit(200),
    admin.from("vendor_claim_requests").select(COLUMNS).neq("status", "pending").order("updated_at", { ascending: false }).limit(50),
  ]);
  const error = pending.error ?? recent.error;
  if (error) {
    console.error("claim requests load failed:", error.code, error.message);
    return problem("Couldn't load claim requests.", 500);
  }
  return NextResponse.json({ pending: pending.data ?? [], recent: recent.data ?? [] });
}

export async function POST(req: Request) {
  const admin = await adminGuard(req);
  if (admin instanceof NextResponse) return admin;

  let body: { id?: unknown; action?: unknown };
  try {
    body = await req.json();
  } catch {
    return problem("Bad request.", 400);
  }
  const id = typeof body.id === "string" && ID.test(body.id) ? body.id : "";
  if (!id) return problem("Missing request.", 400);

  const { data } = await admin.from("vendor_claim_requests").select(COLUMNS).eq("id", id).maybeSingle();
  const row = data as Row | null;
  if (!row) return problem("That request no longer exists.", 404);
  const reviewer = (await adminUsername(admin, req)) || null;

  if (body.action === "approve") return approve(admin, row, reviewer);
  if (body.action === "decline") return decline(admin, row, reviewer);
  if (body.action === "undo") return undo(admin, row, reviewer);
  return problem("Unknown action.", 400);
}

/** Moves a request on, only if it is still in the state the admin saw. */
async function move(admin: SupabaseClient, row: Row, status: Row["status"], reviewer: string | null): Promise<boolean> {
  const now = new Date().toISOString();
  const { data, error } = await admin
    .from("vendor_claim_requests")
    .update({ status, reviewed_at: now, reviewed_by: reviewer, updated_at: now })
    .eq("id", row.id)
    .eq("status", row.status)
    .select("id")
    .maybeSingle();
  if (error) console.error("claim request update failed:", error.code, error.message);
  return Boolean(data) && !error;
}

async function approve(admin: SupabaseClient, row: Row, reviewer: string | null) {
  if (row.status !== "pending") return problem("Already reviewed.", 409);
  const [{ data: claim, error }, { count: members, error: memberErr }] = await Promise.all([
    admin.from("vendor_claims").select("id, expires_at").eq("org_id", row.org_id).is("claimed_at", null).limit(1).maybeSingle(),
    admin.from("org_members").select("org_id", { count: "exact", head: true }).eq("org_id", row.org_id),
  ]);
  if (error || memberErr) return problem("Couldn't check that listing. Try again.", 500);
  if (!claim || members) return problem("That listing has already been claimed.", 409);
  if (await isSuppressed(admin, row.email)) return problem(`${row.email} opted out of our emails, so the link can't be sent there.`, 409);

  // Taken first, so two admins clicking at once send one link.
  if (!(await move(admin, row, "approved", reviewer))) return problem("Already reviewed.", 409);
  const sent = await deliverClaimLink(admin, {
    claim: { id: claim.id as string, expires_at: claim.expires_at as string },
    orgId: row.org_id,
    to: row.email,
    requestedBy: null,
    source: "admin",
  });
  if (!sent.ok) {
    await admin.from("vendor_claim_requests").update({ status: "pending", reviewed_at: null, reviewed_by: null }).eq("id", row.id).eq("status", "approved");
    return problem(sent.error, 502);
  }
  // Vouched for, so it becomes the address on file: they can also just sign up with it.
  const { error: attachErr } = await admin.from("vendor_claims").update({ contact_email: row.email }).eq("id", claim.id).is("claimed_at", null);
  if (attachErr) console.error("claim request attach failed:", attachErr.code, attachErr.message);
  return NextResponse.json({ ok: true, status: "approved" });
}

async function decline(admin: SupabaseClient, row: Row, reviewer: string | null) {
  if (row.status !== "pending") return problem("Already reviewed.", 409);
  if (!(await move(admin, row, "declined", reviewer))) return problem("Couldn't save that. Try again.", 409);
  return NextResponse.json({ ok: true, status: "declined" });
}

/**
 * Takes a listing back from whoever claimed it through this request: removes
 * their access, kills the link, and restores the public details saved when they
 * asked. Safe to repeat if a step fails part-way.
 */
async function undo(admin: SupabaseClient, row: Row, reviewer: string | null) {
  if (row.status !== "claimed" || !row.claimed_by) return problem("Only a claimed listing can be undone.", 409);
  const [claimRes, membersRes, orgRes] = await Promise.all([
    admin.from("vendor_claims").select("id, contact_email, claimed_by").eq("org_id", row.org_id).limit(1).maybeSingle(),
    admin.from("org_members").select("user_id").eq("org_id", row.org_id),
    admin.from("organizations").select("subscription_status").eq("id", row.org_id).maybeSingle(),
  ]);
  if (claimRes.error || membersRes.error || orgRes.error) return problem("Couldn't check that listing. Try again.", 500);
  const claim = claimRes.data;
  if (!claim || claim.claimed_by !== row.claimed_by) return problem("This listing has changed hands since. Sort it out by hand.", 409);
  if ((membersRes.data ?? []).some((m) => m.user_id !== row.claimed_by)) {
    return problem("Other people have been added to this account. Sort it out by hand.", 409);
  }
  if (["active", "trialing", "past_due"].includes(String(orgRes.data?.subscription_status ?? ""))) {
    return problem("This account has a paid plan. Cancel it in Stripe first.", 409);
  }

  const { error: memberErr } = await admin.from("org_members").delete().eq("org_id", row.org_id).eq("user_id", row.claimed_by);
  if (memberErr) {
    console.error("undo claim: member delete failed:", memberErr.code, memberErr.message);
    return problem("Couldn't undo that claim. Nothing was changed.", 500);
  }
  if (row.listing_before) {
    const { error } = await admin.from("vendor_profiles").update(row.listing_before).eq("org_id", row.org_id);
    if (error) {
      console.error("undo claim: restore failed:", error.code, error.message);
      return problem("Their access was removed, but the listing's details weren't restored. Press Undo again.", 500);
    }
  }
  const { error: claimErr } = await admin
    .from("vendor_claims")
    .update({
      claimed_at: null,
      claimed_by: null,
      // Nobody has this token, and it is already expired: the used link stays dead.
      token_hash: tokenHash(randomBytes(32).toString("base64url")),
      expires_at: new Date().toISOString(),
      ...(String(claim.contact_email ?? "").toLowerCase() === row.email ? { contact_email: null } : {}),
    })
    .eq("id", claim.id);
  if (claimErr) {
    console.error("undo claim: claim reset failed:", claimErr.code, claimErr.message);
    return problem("Their access was removed, but the listing isn't claimable again yet. Press Undo again.", 500);
  }
  if (!(await move(admin, row, "reversed", reviewer))) return problem("The claim was undone, but the list didn't update. Refresh the page.", 500);
  return NextResponse.json({ ok: true, status: "reversed" });
}
