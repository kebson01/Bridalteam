import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { fakeSupabase, type FakeTables } from "../test/fake-supabase";

/** Who gets a claim link by themselves, who waits for a person, and what stops abuse. */

const { sendEmail } = vi.hoisted(() => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/email", async (original) => ({ ...(await original<typeof import("@/lib/email")>()), sendEmail }));

import { recordClaimCompleted, REQUESTS_PER_DAY, REQUESTS_PER_LISTING, submitClaimRequest } from "./claim-request";
import { PUBLIC_DAILY_CAP, resendExpiredClaimLink } from "./claim-link";
import { FOUNDING_VENDOR_NOTE } from "./outreach/config";
import { claimToken, tokenHash } from "./outreach/tokens";

const ORG = "org-1";
const SECRET = "x".repeat(40);
const future = () => new Date(Date.now() + 90 * 864e5).toISOString();
const past = () => new Date(Date.now() - 864e5 * 3).toISOString();

function world(over: Partial<FakeTables> = {}, claim: Record<string, unknown> = {}): FakeTables {
  return {
    vendor_profiles: [{ org_id: ORG, business_name: "Her <Florist>", website: "https://www.herflorist.com/", phone: "555", status: "published" }],
    vendor_claims: [{ id: "c1", org_id: ORG, contact_email: null, claimed_at: null, expires_at: future(), token_hash: "old", ...claim }],
    org_members: [],
    organizations: [],
    outreach_suppressions: [],
    outreach_events: [],
    vendor_claim_requests: [],
    ...over,
  };
}
const ask = (t: FakeTables, email = "maria@herflorist.com", fail: { table: string; op: string }[] = []) =>
  submitClaimRequest(fakeSupabase(t, fail), ORG, { name: "Maria", email, note: "" }, null);
const linksTo = () => sendEmail.mock.calls.map((c) => c[0]).filter((m) => m.html.includes("/claim/"));
const linkToken = () => /\/claim\/([\w-]+)/.exec(linksTo()[0].html)![1];

beforeEach(() => {
  sendEmail.mockReset();
  sendEmail.mockResolvedValue({ sent: true });
  vi.stubEnv("OUTREACH_SECRET", SECRET);
});

describe("submitClaimRequest", () => {
  it("emails a working link to an address at the listing's own website", async () => {
    const t = world();
    expect(await ask(t)).toEqual({ error: null, outcome: "sent" });
    expect(linksTo()).toHaveLength(1);
    expect(linksTo()[0].to).toBe("maria@herflorist.com");
    expect(linksTo()[0].html).toContain("Her &lt;Florist&gt;");
    expect(t.vendor_claims[0].token_hash).toBe(createHash("sha256").update(linkToken()).digest("hex"));
    // Not the campaign's shared link, and the unproven address isn't put on file.
    expect(linkToken()).not.toBe(claimToken(SECRET, ORG));
    expect(t.vendor_claims[0].contact_email).toBeNull();
    expect(t.vendor_claim_requests[0]).toMatchObject({ status: "link_sent", auto: true, listing_before: { phone: "555" } });
  });

  async function reviewed(t: FakeTables, reason: string, email?: string) {
    expect(await ask(t, email)).toEqual({ error: null, outcome: "review" });
    expect(linksTo()).toHaveLength(0);
    expect(t.vendor_claims[0].token_hash).toBe("old");
    expect(t.vendor_claim_requests.at(-1)).toMatchObject({ status: "pending", review_reason: reason });
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0][0]).toMatchObject({ to: "vendors@bridalteam.com" });
  }

  it("holds a personal address for review", () => reviewed(world(), "free_email", "maria@gmail.com"));
  it("holds a listing that already has an address on file", () => reviewed(world({}, { contact_email: "owner@x.com" }), "has_contact_email"));
  it("holds a website used by another listing, claimed or not", () => {
    const t = world();
    t.vendor_profiles.push({ org_id: "org-2", website: "http://herflorist.com/miami", status: "draft" });
    return reviewed(t, "multiple_listings");
  });
  it("holds a listing whose claim was undone before", () =>
    reviewed(world({ vendor_claim_requests: [{ org_id: ORG, email: "bad@herflorist.com", status: "reversed", created_at: past() }] }), "reversed_before"));
  it("holds a second person asking the same day", () =>
    reviewed(world({ outreach_events: [{ org_id: ORG, kind: "claim_link_sent", created_at: new Date().toISOString(), detail: { source: "work_email" } }] }), "already_sent"));
  it("holds requests past the day's public limit", () =>
    reviewed(
      world({
        outreach_events: Array.from({ length: PUBLIC_DAILY_CAP }, (_, i) => ({ org_id: `o${i}`, kind: "claim_link_sent", created_at: new Date().toISOString(), detail: { source: "work_email" } })),
      }),
      "daily_cap",
    ));

  it("hands over to a person when the email can't be sent", async () => {
    const t = world();
    sendEmail.mockResolvedValueOnce({ sent: false });
    expect((await ask(t)).outcome).toBe("review");
    expect(t.vendor_claim_requests[0]).toMatchObject({ status: "pending", review_reason: "send_failed" });
  });

  it("asking twice sends once", async () => {
    const t = world();
    await ask(t);
    expect((await ask(t)).outcome).toBe("sent");
    expect(linksTo()).toHaveLength(1);
    expect(t.vendor_claim_requests).toHaveLength(1);
  });

  it.each([
    ["owned", world({ org_members: [{ org_id: ORG, user_id: "u" }] })],
    ["claimed", world({}, { claimed_at: past() })],
    ["unpublished", world({ vendor_profiles: [{ org_id: ORG, website: "https://herflorist.com", status: "draft" }] })],
    ["opted out", world({ outreach_suppressions: [{ email: "maria@herflorist.com" }] })],
    ["busy listing", world({ vendor_claim_requests: Array.from({ length: REQUESTS_PER_LISTING }, (_, i) => ({ org_id: ORG, email: `${i}@x.com`, status: "declined", created_at: new Date().toISOString() })) })],
    ["busy day", world({ vendor_claim_requests: Array.from({ length: REQUESTS_PER_DAY }, (_, i) => ({ org_id: `o${i}`, email: "a@x.com", status: "pending", created_at: new Date().toISOString() })) })],
  ])("refuses, emailing nobody: %s", async (_label, t) => {
    const before = t.vendor_claim_requests.length;
    expect((await ask(t)).error).toBeTruthy();
    expect(sendEmail).not.toHaveBeenCalled();
    expect(t.vendor_claim_requests).toHaveLength(before);
  });

  it.each(["vendor_claim_requests", "org_members", "vendor_claims", "outreach_suppressions"])("sends no link when %s can't be read", async (table) => {
    expect((await ask(world(), undefined, [{ table, op: "select" }])).outcome).toBeNull();
    expect(linksTo()).toHaveLength(0);
  });
});

describe("recordClaimCompleted", () => {
  it("closes an automatic request and tells the team", async () => {
    const t = world();
    await ask(t);
    sendEmail.mockClear();
    await recordClaimCompleted(fakeSupabase(t), ORG, "user-1");
    expect(t.vendor_claim_requests[0]).toMatchObject({ status: "claimed", claimed_by: "user-1" });
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0][0].subject).toMatch(/Claimed automatically/);
    await recordClaimCompleted(fakeSupabase(t), ORG, "user-1");
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it("starts a founding vendor's free year on the day they claim, and leaves other plans alone", async () => {
    const early = past();
    const t = world({ organizations: [
      { id: ORG, comp_plan: "pro", comp_note: FOUNDING_VENDOR_NOTE, comp_expires_at: early },
      { id: "org-2", comp_plan: "pro", comp_note: FOUNDING_VENDOR_NOTE, comp_expires_at: early },
      { id: "org-3", comp_plan: "pro", comp_note: "Friend of the team", comp_expires_at: early },
    ] });
    await recordClaimCompleted(fakeSupabase(t), ORG, "user-1");
    await recordClaimCompleted(fakeSupabase(t), "org-3", "user-3");
    const days = (new Date(String(t.organizations[0].comp_expires_at)).getTime() - Date.now()) / 864e5;
    expect(Math.round(days)).toBe(365);
    expect(t.organizations[1].comp_expires_at).toBe(early);
    expect(t.organizations[2].comp_expires_at).toBe(early);
  });

  it("does nothing for a claim that didn't come from a request", async () => {
    await recordClaimCompleted(fakeSupabase(world()), ORG, "user-1");
    expect(sendEmail).not.toHaveBeenCalled();
  });
});

describe("resendExpiredClaimLink", () => {
  it("sends a brand-new link to the address on file and leaves the old one dead", async () => {
    const old = claimToken(SECRET, ORG);
    const t = world({}, { contact_email: "owner@herflorist.com", expires_at: past(), token_hash: tokenHash(old) });
    const result = await resendExpiredClaimLink(fakeSupabase(t), old);
    expect(result).toEqual({ error: null, sentTo: "ow•••@herflorist.com" });
    expect(linksTo()[0].to).toBe("owner@herflorist.com");
    expect(linkToken()).not.toBe(old);
    expect(t.vendor_claims[0].token_hash).toBe(tokenHash(linkToken()));
    expect(new Date(String(t.vendor_claims[0].expires_at)).getTime()).toBeGreaterThan(Date.now());
  });

  it("sends nothing for a link we don't know", async () => {
    expect((await resendExpiredClaimLink(fakeSupabase(world()), "nope")).sentTo).toBeNull();
    expect(sendEmail).not.toHaveBeenCalled();
  });
});
