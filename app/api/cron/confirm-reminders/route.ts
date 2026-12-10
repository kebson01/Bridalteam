import { timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { MAX_PER_RUN, needsReminder, newNonce, reminderEmail, reminderLink, type ReminderUser } from "@/lib/confirm-reminder";

export const dynamic = "force-dynamic";

/**
 * Daily: one "confirm your email" reminder to anyone who signed up 1–30 days
 * ago and never confirmed. Called by .github/workflows/confirm-reminders.yml
 * with `Authorization: Bearer $CRON_SECRET`. See lib/confirm-reminder.ts.
 *
 * Each person gets at most one reminder: sent_at is stored before sending,
 * and cleared again only if the send fails.
 */

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) return false;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: Request): Promise<Response> {
  if (!authorized(req)) return new Response("Not found", { status: 404 });
  if (!process.env.RESEND_API_KEY) return Response.json({ error: "RESEND_API_KEY is not set" }, { status: 503 });

  const admin = supabaseAdmin();
  if (!admin) return Response.json({ error: "SUPABASE_SERVICE_ROLE_KEY is not set" }, { status: 503 });

  const now = Date.now();
  const due: ReminderUser[] = [];
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) {
      console.error("confirm-reminders: listUsers failed:", error.message);
      return Response.json({ error: "list failed" }, { status: 500 });
    }
    const users = (data?.users ?? []) as ReminderUser[];
    for (const u of users) if (needsReminder(u, now)) due.push(u);
    if (users.length < 1000) break;
  }

  let sent = 0;
  let failed = 0;
  for (const u of due.slice(0, MAX_PER_RUN)) {
    const { nonce, hash } = newNonce();
    const sentAt = new Date(now).toISOString();
    const mark = await admin.auth.admin.updateUserById(u.id, {
      app_metadata: { confirm_reminder: { sent_at: sentAt, nonce_hash: hash } },
    });
    if (mark.error) {
      console.error("confirm-reminders: mark failed:", mark.error.message);
      failed++;
      continue;
    }
    const { subject, html } = reminderEmail(reminderLink(u.id, nonce));
    const res = await sendEmail({ to: u.email as string, subject, html });
    if (res.sent) {
      sent++;
    } else {
      failed++;
      // Leave them eligible for tomorrow's run.
      await admin.auth.admin.updateUserById(u.id, { app_metadata: { confirm_reminder: null } });
    }
  }

  const summary = { due: due.length, sent, failed };
  console.log("confirm reminders:", JSON.stringify(summary));
  return Response.json(summary);
}
