import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
import { fakeSupabase, type FakeTables } from "../../../../test/fake-supabase";

const { sendEmail } = vi.hoisted(() => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/email", async (original) => ({ ...(await original<typeof import("@/lib/email")>()), sendEmail }));
let authorized = true;
let tables: FakeTables;
vi.mock("@/lib/admin-auth", () => ({
  adminGuard: async () => (authorized ? fakeSupabase(tables) : NextResponse.json({ error: "Not authorized." }, { status: 401 })),
  adminUsername: async () => "kebson",
}));

import { GET, POST } from "./route";

const ID = "11111111-1111-4111-8111-111111111111";
const act = (action: string, id = ID) => POST(new Request("https://x.test/", { method: "POST", body: JSON.stringify({ id, action }) }));

beforeEach(() => {
  authorized = true;
  sendEmail.mockReset();
  sendEmail.mockResolvedValue({ sent: true });
  tables = {
    vendor_claim_requests: [
      { id: ID, org_id: "o1", name: "Maria", email: "maria@gmail.com", status: "pending", auto: false, claimed_by: null, created_at: "2026-12-01", updated_at: "2026-12-01", listing_before: { business_name: "Her Florist", phone: "555" } },
    ],
    vendor_claims: [{ id: "c1", org_id: "o1", contact_email: null, claimed_at: null, claimed_by: null, expires_at: "2027-12-01T00:00:00Z", token_hash: "old" }],
    vendor_profiles: [{ org_id: "o1", business_name: "Her Florist", phone: "555", status: "published" }],
    organizations: [{ id: "o1", subscription_status: null }],
    org_members: [],
    outreach_suppressions: [],
    outreach_events: [],
  };
});

/** As if Maria had used her approved link and edited the page. */
function claimed() {
  Object.assign(tables.vendor_claim_requests[0], { status: "claimed", claimed_by: "u1" });
  Object.assign(tables.vendor_claims[0], { claimed_at: "2026-12-02", claimed_by: "u1", contact_email: "maria@gmail.com" });
  tables.vendor_profiles[0].phone = "666";
  tables.org_members = [{ org_id: "o1", user_id: "u1" }];
}

describe("/api/admin/claim-requests", () => {
  it("requires an admin", async () => {
    authorized = false;
    expect((await act("approve")).status).toBe(401);
    expect((await GET(new Request("https://x.test/"))).status).toBe(401);
    expect(tables.vendor_claim_requests[0].status).toBe("pending");
  });

  it("lists what's waiting", async () => {
    const body = await (await GET(new Request("https://x.test/"))).json();
    expect(body.pending).toHaveLength(1);
    expect(body.recent).toHaveLength(0);
  });

  it("approving emails a link once and puts the address on file", async () => {
    expect((await act("approve")).status).toBe(200);
    expect((await act("approve")).status).toBe(409);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0][0].to).toBe("maria@gmail.com");
    expect(tables.vendor_claims[0].contact_email).toBe("maria@gmail.com");
    expect(tables.vendor_claims[0].token_hash).not.toBe("old");
    expect(tables.vendor_claim_requests[0]).toMatchObject({ status: "approved", reviewed_by: "kebson" });
  });

  it("goes back to waiting when the email fails", async () => {
    sendEmail.mockResolvedValue({ sent: false });
    expect((await act("approve")).status).toBe(502);
    expect(tables.vendor_claim_requests[0].status).toBe("pending");
    expect(tables.vendor_claims[0].contact_email).toBeNull();
  });

  it("won't approve an owned listing or an opted-out address", async () => {
    tables.org_members = [{ org_id: "o1", user_id: "u9" }];
    expect((await act("approve")).status).toBe(409);
    tables.org_members = [];
    tables.outreach_suppressions = [{ email: "maria@gmail.com" }];
    expect((await act("approve")).status).toBe(409);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("declining emails nobody", async () => {
    expect((await act("decline")).status).toBe(200);
    expect(tables.vendor_claim_requests[0].status).toBe("declined");
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("undo removes access, restores the details and kills the link", async () => {
    claimed();
    expect((await act("undo")).status).toBe(200);
    expect(tables.org_members).toHaveLength(0);
    expect(tables.vendor_profiles[0].phone).toBe("555");
    expect(tables.vendor_claims[0]).toMatchObject({ claimed_at: null, claimed_by: null, contact_email: null });
    expect(tables.vendor_claims[0].token_hash).not.toBe("old");
    expect(new Date(String(tables.vendor_claims[0].expires_at)).getTime()).toBeLessThanOrEqual(Date.now());
    expect(tables.vendor_claim_requests[0].status).toBe("reversed");
  });

  it.each([
    ["a paid plan", () => (tables.organizations[0].subscription_status = "active")],
    ["other members", () => tables.org_members.push({ org_id: "o1", user_id: "u2" })],
    ["a different owner", () => (tables.vendor_claims[0].claimed_by = "u2")],
  ])("undo leaves alone a listing with %s", async (_label, change) => {
    claimed();
    change();
    const members = tables.org_members.length;
    expect((await act("undo")).status).toBe(409);
    expect(tables.org_members).toHaveLength(members);
    expect(tables.vendor_profiles[0].phone).toBe("666");
  });

  it("won't undo something that was never claimed", async () => {
    expect((await act("undo")).status).toBe(409);
  });
});
