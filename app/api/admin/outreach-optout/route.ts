import { NextResponse } from "next/server";
import { adminGuard } from "@/lib/admin-auth";
import { suppressAddress } from "@/lib/outreach/unsubscribe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * A vendor replied to a campaign email with "no", "not interested", "stop"
 * or "delete it". Stops every further campaign email to that address and,
 * if they asked, takes their (unclaimed) listing off the site.
 */
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export async function POST(req: Request) {
  const guard = await adminGuard(req);
  if (guard instanceof NextResponse) return guard;

  let body: { email?: unknown; note?: unknown; remove?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!EMAIL.test(email)) return NextResponse.json({ error: "That doesn't look like an email address." }, { status: 400 });
  const note = typeof body.note === "string" ? body.note.slice(0, 300) : undefined;

  try {
    const result = await suppressAddress(guard, email, { note, removeListing: body.remove === true });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("outreach opt-out failed:", err);
    return NextResponse.json({ error: "Couldn't save that." }, { status: 500 });
  }
}
