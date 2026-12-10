import { describe, expect, it, vi, beforeEach } from "vitest";

const listUsers = vi.fn();
const updateUserById = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: () => ({ auth: { admin: { listUsers: (...a: unknown[]) => listUsers(...a), updateUserById: (...a: unknown[]) => updateUserById(...a) } } }),
}));
const sendEmail = vi.fn();
vi.mock("@/lib/email", async (orig) => ({ ...(await orig<typeof import("@/lib/email")>()), sendEmail: (...a: unknown[]) => sendEmail(...a) }));

import { POST } from "./route";

const SECRET = "s".repeat(40);
const req = (auth?: string) =>
  new Request("https://bridalteam.com/api/cron/confirm-reminders", { method: "POST", headers: auth ? { authorization: auth } : {} });
const DAY = 24 * 60 * 60 * 1000;
const u = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  email: `${id}@example.com`,
  email_confirmed_at: null,
  created_at: new Date(Date.now() - 3 * DAY).toISOString(),
  app_metadata: {},
  ...over,
});

beforeEach(() => {
  listUsers.mockReset();
  updateUserById.mockReset().mockResolvedValue({ error: null });
  sendEmail.mockReset().mockResolvedValue({ sent: true });
  process.env.CRON_SECRET = SECRET;
  process.env.RESEND_API_KEY = "re_test";
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("POST /api/cron/confirm-reminders", () => {
  it("hides itself without the right secret", async () => {
    expect((await POST(req())).status).toBe(404);
    expect((await POST(req("Bearer wrong"))).status).toBe(404);
    expect(listUsers).not.toHaveBeenCalled();
  });

  it("reminds only the unconfirmed, marking each before sending", async () => {
    listUsers.mockResolvedValue({
      data: { users: [u("a"), u("b", { email_confirmed_at: new Date().toISOString() }), u("c", { app_metadata: { confirm_reminder: { sent_at: "x" } } })] },
      error: null,
    });
    const res = await POST(req(`Bearer ${SECRET}`));
    expect(await res.json()).toEqual({ due: 1, sent: 1, failed: 0 });
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0][0].to).toBe("a@example.com");
    expect(updateUserById).toHaveBeenCalledTimes(1);
    expect(updateUserById.mock.invocationCallOrder[0]).toBeLessThan(sendEmail.mock.invocationCallOrder[0]);
    const meta = updateUserById.mock.calls[0][1].app_metadata.confirm_reminder;
    expect(meta.nonce_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(sendEmail.mock.calls[0][0].html).not.toContain(meta.nonce_hash);
  });

  it("clears the marker when the send fails, so tomorrow retries", async () => {
    listUsers.mockResolvedValue({ data: { users: [u("a")] }, error: null });
    sendEmail.mockResolvedValue({ sent: false, reason: "status_500" });
    expect(await (await POST(req(`Bearer ${SECRET}`))).json()).toEqual({ due: 1, sent: 0, failed: 1 });
    expect(updateUserById).toHaveBeenLastCalledWith("a", { app_metadata: { confirm_reminder: null } });
  });

  it("doesn't send when it can't mark the person first", async () => {
    listUsers.mockResolvedValue({ data: { users: [u("a")] }, error: null });
    updateUserById.mockResolvedValue({ error: { message: "boom" } });
    expect(await (await POST(req(`Bearer ${SECRET}`))).json()).toEqual({ due: 1, sent: 0, failed: 1 });
    expect(sendEmail).not.toHaveBeenCalled();
  });
});
