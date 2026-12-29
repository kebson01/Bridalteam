import { expect, it, vi } from "vitest";
import { fakeSupabase } from "../../../../test/fake-supabase";

// More unclaimed listings than PostgREST returns in one go.
const pad = (i: number) => String(i).padStart(5, "0");
const tables = {
  vendor_claims: Array.from({ length: 2599 }, (_, i) => ({ id: pad(i), org_id: `org-${pad(i)}`, contact_email: null, claimed_at: i === 7 ? "2026-12-01" : null, expires_at: "2027-01-01" })),
  vendor_profiles: Array.from({ length: 2599 }, (_, i) => ({ org_id: `org-${pad(i)}`, business_name: `Vendor ${pad(i)}`, phone: `(954) 55${pad(i).slice(0, 1)}-${pad(i).slice(1)}`, status: "published" })),
};
vi.mock("@/lib/admin-auth", () => ({ adminGuard: async () => fakeSupabase(tables) }));

import { GET } from "./route";

const search = async (q: string) =>
  (await (await GET(new Request(`https://x.test/?q=${encodeURIComponent(q)}`))).json()).results.map((r: { org_id: string }) => r.org_id);

it("finds a listing past the first 1,000, by name and by phone", async () => {
  expect(await search("Vendor 02598")).toEqual(["org-02598"]);
  expect(await search("954-550-2598")).toEqual(["org-02598"]);
});

it("doesn't show a claimed listing", async () => {
  expect(await search("Vendor 00007")).toEqual([]);
});
