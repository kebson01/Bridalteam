import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { emailLayout } from "@/lib/email";
import { SITE_URL } from "@/lib/site";

/**
 * One reminder for people who signed up but never confirmed their email.
 *
 * Supabase's own confirmation link expires after an hour, so the reminder
 * doesn't carry one. It links to /auth/finish-signup with a random nonce
 * (only its hash is stored, in the user's app_metadata). Pressing the button
 * there mints a fresh link server-side and confirms on the spot. A button,
 * not a bare GET, so mail scanners that open links can't use it up.
 *
 * The link works only while the account is unconfirmed, so once used it can't
 * be replayed to log in.
 */

export const REMIND_AFTER_MS = 24 * 60 * 60 * 1000;
/** Don't chase sign-ups older than this: they've moved on, and it reads as spam. */
export const REMIND_WITHIN_MS = 30 * 24 * 60 * 60 * 1000;
export const LINK_TTL_MS = 3 * 24 * 60 * 60 * 1000;
/** Per run. A day's sign-ups are far below this; it caps a bad query. */
export const MAX_PER_RUN = 25;

export type ReminderMeta = { sent_at?: string | null; nonce_hash?: string | null };

export type ReminderUser = {
  id: string;
  email?: string | null;
  email_confirmed_at?: string | null;
  created_at: string;
  app_metadata?: Record<string, unknown> | null;
};

export function reminderMeta(u: Pick<ReminderUser, "app_metadata">): ReminderMeta {
  const m = u.app_metadata?.confirm_reminder;
  return m && typeof m === "object" ? (m as ReminderMeta) : {};
}

export function needsReminder(u: ReminderUser, now: number): boolean {
  if (!u.email || u.email_confirmed_at) return false;
  if (reminderMeta(u).sent_at) return false;
  const age = now - Date.parse(u.created_at);
  return age >= REMIND_AFTER_MS && age <= REMIND_WITHIN_MS;
}

export function hashNonce(nonce: string): string {
  return createHash("sha256").update(nonce).digest("hex");
}

export function newNonce(): { nonce: string; hash: string } {
  const nonce = randomBytes(24).toString("base64url");
  return { nonce, hash: hashNonce(nonce) };
}

export type LinkCheck = "ok" | "already_confirmed" | "expired" | "invalid";

export function checkReminderLink(u: ReminderUser, nonce: string, now: number): LinkCheck {
  if (u.email_confirmed_at) return "already_confirmed";
  const meta = reminderMeta(u);
  if (!meta.nonce_hash || !meta.sent_at || !/^[A-Za-z0-9_-]{20,64}$/.test(nonce)) return "invalid";
  const a = Buffer.from(hashNonce(nonce));
  const b = Buffer.from(meta.nonce_hash);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return "invalid";
  if (now - Date.parse(meta.sent_at) > LINK_TTL_MS) return "expired";
  return "ok";
}

export function reminderLink(userId: string, nonce: string): string {
  return `${SITE_URL}/auth/finish-signup?u=${encodeURIComponent(userId)}&n=${encodeURIComponent(nonce)}`;
}

export function reminderEmail(link: string): { subject: string; html: string } {
  return {
    subject: "Finish setting up your Bridal Team account",
    html: emailLayout(
      "One quick step left",
      `<p>You started a Bridal Team account but haven't confirmed your email yet, so you can't log in.</p>
       <p>Press the button to confirm it. The link works for 3 days.</p>
       <p style="color:#9a938d;font-size:13px;">If you didn't sign up, ignore this email and nothing will happen. We won't send another reminder.</p>`,
      { label: "Confirm my email", url: link },
    ),
  };
}
