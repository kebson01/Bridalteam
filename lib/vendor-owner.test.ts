import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { listingHasOwner, ownerEmails } from "./vendor-owner";

function fake(rows: { user_id: string }[], opts: { error?: boolean; emails?: Record<string, string> } = {}) {
  return {
    from: () => ({
      select: (_cols: string, o?: { head?: boolean }) => ({
        eq: async () =>
          o?.head
            ? { count: opts.error ? null : rows.length, error: opts.error ? { code: "x", message: "down" } : null }
            : { data: rows, error: null },
      }),
    }),
    auth: { admin: { getUserById: async (id: string) => ({ data: { user: opts.emails?.[id] ? { email: opts.emails[id] } : null } }) } },
  } as unknown as SupabaseClient;
}

describe("listingHasOwner", () => {
  it("is true only when someone has an account on the listing", async () => {
    expect(await listingHasOwner(fake([{ user_id: "u1" }]), "org")).toBe(true);
    expect(await listingHasOwner(fake([]), "org")).toBe(false);
  });
  it("fails closed: no client or a lookup error hides the inquiry form", async () => {
    expect(await listingHasOwner(null, "org")).toBe(false);
    expect(await listingHasOwner(fake([{ user_id: "u1" }], { error: true }), "org")).toBe(false);
  });
});

describe("ownerEmails", () => {
  it("returns the owners' login emails, skipping accounts without one", async () => {
    const db = fake([{ user_id: "u1" }, { user_id: "u2" }], { emails: { u1: "owner@example.com" } });
    expect(await ownerEmails(db, "org")).toEqual(["owner@example.com"]);
  });
});
