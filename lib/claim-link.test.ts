import { describe, it, expect, vi, beforeEach } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * The claim-link sender can be triggered by anyone from a public listing page,
 * so the interesting behaviour is in who it will and will not email: only the
 * listing's own address, never twice a day, never an unsubscribed address,
 * and never past the public page's daily cap.
 */

const sendEmail = vi.fn();
vi.mock("@/lib/email", () => ({ sendEmail }));

type Call = { table: string; op: string; filters: Record<string, unknown>; payload?: unknown };
type Handler = (c: Call) => { data?: unknown; count?: number | null; error?: unknown };

/** A just-enough PostgREST builder: records each query and answers from `handler`. */
function fakeAdmin(handler: Handler) {
  const calls: Call[] = [];
  const from = (table: string) => {
    const call: Call = { table, op: "select", filters: {} };
    const b: Record<string, unknown> = {};
    const chain = (fn: (...a: unknown[]) => void) => (...a: unknown[]) => (fn(...a), b);
    b.select = chain(() => {});
    b.update = chain((p) => ((call.op = "update"), (call.payload = p)));
    b.insert = (p: unknown) => {
      call.op = "insert";
      call.payload = p;
      calls.push(call);
      return Promise.resolve(handler(call));
    };
    b.eq = chain((k, v) => (call.filters[k as string] = v));
    b.is = chain((k, v) => (call.filters[`is:${k}`] = v));
    b.not = chain((k) => (call.filters[`not:${k}`] = true));
    b.in = chain((k, v) => (call.filters[k as string] = v));
    b.gte = chain((k) => (call.filters[`gte:${k}`] = true));
    b.limit = chain(() => {});
    b.maybeSingle = () => (calls.push(call), Promise.resolve(handler(call)));
    b.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => {
      calls.push(call);
      return Promise.resolve(handler(call)).then(res, rej);
    };
    return b;
  };
  return { admin: { from } as unknown as SupabaseClient, calls };
}

type World = {
  claim?: { id: string; contact_email: string | null; claimed_at: null; expires_at: string } | null;
  members?: number;
  suppressed?: number;
  sentToday?: number;
  publicToday?: number;
};

function world(w: World): Handler {
  return (c) => {
    if (c.table === "org_members") return { count: w.members ?? 0 };
    if (c.table === "vendor_claims" && c.op === "select") {
      const claim = w.claim === undefined ? { id: "c1", contact_email: "Owner@Example.com", claimed_at: null, expires_at: new Date().toISOString() } : w.claim;
      return { data: claim };
    }
    if (c.table === "vendor_claims") return { data: { id: "c1" }, error: null };
    if (c.table === "outreach_suppressions") return { count: w.suppressed ?? 0 };
    if (c.table === "outreach_events" && c.op === "insert") return { error: null };
    if (c.table === "outreach_events") {
      return { count: "detail->>source" in c.filters ? (w.publicToday ?? 0) : (w.sentToday ?? 0) };
    }
    if (c.table === "vendor_profiles") return { data: { business_name: "Amore <Events>" } };
    return {};
  };
}

async function send(w: World, source: "onboarding" | "listing_page" = "listing_page") {
  const { sendListingClaimLink } = await import("./claim-link");
  const fake = fakeAdmin(world(w));
  const result = await sendListingClaimLink(fake.admin, "org-1", { requestedBy: null, source });
  return { result, calls: fake.calls };
}

beforeEach(() => {
  vi.resetModules();
  sendEmail.mockReset();
  sendEmail.mockResolvedValue({ sent: true });
  vi.stubEnv("OUTREACH_SECRET", "x".repeat(40));
});

describe("sendListingClaimLink", () => {
  it("emails the listing's own address and reports it masked", async () => {
    const { result, calls } = await send({});
    expect(result).toEqual({ error: null, sentTo: "ow•••@example.com" });
    expect(sendEmail).toHaveBeenCalledTimes(1);
    const mail = sendEmail.mock.calls[0][0];
    expect(mail.to).toBe("owner@example.com");
    expect(mail.html).toContain("/claim/");
    expect(mail.html).toContain("Amore &lt;Events&gt;"); // escaped
    const logged = calls.find((c) => c.table === "outreach_events" && c.op === "insert");
    expect(logged?.payload).toMatchObject({ kind: "claim_link_sent", detail: { source: "listing_page" } });
  });

  it("refreshes the stored token so the emailed link works", async () => {
    const { calls } = await send({});
    const update = calls.find((c) => c.table === "vendor_claims" && c.op === "update");
    expect(update?.payload).toHaveProperty("token_hash");
    expect(update?.filters["is:claimed_at"]).toBeNull();
  });

  it("refuses a listing someone already owns", async () => {
    const { result } = await send({ members: 1 });
    expect(result.error).toMatch(/already been claimed/);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("explains when there's no address on file", async () => {
    const { result } = await send({ claim: null });
    expect(result.error).toMatch(/don't have an email address/);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("never mails an address that unsubscribed", async () => {
    const { result } = await send({ suppressed: 1 });
    expect(result.error).toMatch(/opted out/);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("doesn't send twice in a day, but still says where it went", async () => {
    const { result } = await send({ sentToday: 1 });
    expect(result).toEqual({ error: null, sentTo: "ow•••@example.com" });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("stops the public page at its daily cap", async () => {
    const { PUBLIC_DAILY_CAP } = await import("./claim-link");
    const { result } = await send({ publicToday: PUBLIC_DAILY_CAP });
    expect(result.error).toMatch(/can't send claim links right now/);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("doesn't apply the public cap to signed-in onboarding requests", async () => {
    const { PUBLIC_DAILY_CAP } = await import("./claim-link");
    const { result } = await send({ publicToday: PUBLIC_DAILY_CAP }, "onboarding");
    expect(result.error).toBeNull();
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it("sends nothing without the outreach secret", async () => {
    vi.stubEnv("OUTREACH_SECRET", "");
    const { result } = await send({});
    expect(result.error).toMatch(/can't send claim links/);
    expect(sendEmail).not.toHaveBeenCalled();
  });
});

describe("getClaimOffer", () => {
  async function offer(claims: { contact_email: string | null }[], members = 0) {
    const { getClaimOffer } = await import("./claim-link");
    const fake = fakeAdmin((c) => (c.table === "org_members" ? { count: members } : { data: claims }));
    return getClaimOffer(fake.admin, "org-1");
  }

  it("offers a masked address for an unclaimed listing", async () => {
    expect(await offer([{ contact_email: "owner@example.com" }])).toEqual({ maskedEmail: "ow•••@example.com" });
  });

  it("still offers a claim (by email to us) when there's no address on file", async () => {
    expect(await offer([{ contact_email: null }])).toEqual({ maskedEmail: null });
  });

  it("offers nothing on an owned listing or one never set up to be claimed", async () => {
    expect(await offer([{ contact_email: "owner@example.com" }], 1)).toBeNull();
    expect(await offer([])).toBeNull();
  });
});
