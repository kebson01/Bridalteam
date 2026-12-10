import { describe, expect, it } from "vitest";
import { checkReminderLink, hashNonce, LINK_TTL_MS, needsReminder, newNonce, reminderEmail, reminderLink } from "./confirm-reminder";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse("2026-12-10T15:00:00Z");
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const user = (over: Record<string, unknown> = {}) => ({
  id: "11111111-1111-1111-1111-111111111111",
  email: "a@example.com",
  email_confirmed_at: null,
  created_at: ago(3 * DAY),
  app_metadata: {},
  ...over,
});

describe("needsReminder", () => {
  it("picks unconfirmed sign-ups between 1 and 30 days old", () => {
    expect(needsReminder(user(), NOW)).toBe(true);
    expect(needsReminder(user({ created_at: ago(DAY / 2) }), NOW)).toBe(false);
    expect(needsReminder(user({ created_at: ago(31 * DAY) }), NOW)).toBe(false);
  });
  it("skips confirmed people, missing emails and anyone already reminded", () => {
    expect(needsReminder(user({ email_confirmed_at: ago(DAY) }), NOW)).toBe(false);
    expect(needsReminder(user({ email: null }), NOW)).toBe(false);
    expect(needsReminder(user({ app_metadata: { confirm_reminder: { sent_at: ago(DAY), nonce_hash: "x" } } }), NOW)).toBe(false);
  });
  it("retries someone whose send failed (marker cleared to null)", () => {
    expect(needsReminder(user({ app_metadata: { confirm_reminder: null } }), NOW)).toBe(true);
  });
});

describe("checkReminderLink", () => {
  const { nonce, hash } = newNonce();
  const reminded = (sentAgo: number, over = {}) =>
    user({ app_metadata: { confirm_reminder: { sent_at: ago(sentAgo), nonce_hash: hash } }, ...over });

  it("accepts the right nonce within 3 days", () => {
    expect(checkReminderLink(reminded(DAY), nonce, NOW)).toBe("ok");
  });
  it("refuses a wrong or malformed nonce", () => {
    expect(checkReminderLink(reminded(DAY), newNonce().nonce, NOW)).toBe("invalid");
    expect(checkReminderLink(reminded(DAY), "", NOW)).toBe("invalid");
    expect(checkReminderLink(user(), nonce, NOW)).toBe("invalid");
  });
  it("expires after 3 days", () => {
    expect(checkReminderLink(reminded(LINK_TTL_MS + 1000), nonce, NOW)).toBe("expired");
  });
  it("stops working once the account is confirmed, so it can't be replayed to log in", () => {
    expect(checkReminderLink(reminded(DAY, { email_confirmed_at: ago(1000) }), nonce, NOW)).toBe("already_confirmed");
  });
  it("stores only a hash", () => {
    expect(hash).toBe(hashNonce(nonce));
    expect(hash).not.toContain(nonce);
  });
});

describe("reminderEmail", () => {
  it("links to the button page, not a raw expiring token", () => {
    const link = reminderLink("11111111-1111-1111-1111-111111111111", "abc_DEF-123");
    expect(link).toMatch(/\/auth\/finish-signup\?u=11111111-1111-1111-1111-111111111111&n=abc_DEF-123$/);
    const { subject, html } = reminderEmail(link);
    expect(subject).toMatch(/Bridal Team/);
    expect(html).toContain(link);
    expect(html).toContain("3 days");
  });
});
