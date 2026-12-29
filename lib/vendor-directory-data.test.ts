import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  rows: [] as { org_id: string; business_name: string; vendor_plan: string }[],
  error: null as { code: string; message: string } | null,
  profileReads: 0,
}));

vi.mock("@/lib/supabase", () => ({
  supabasePublic: () => ({
    from: (table: string) => {
      let after = "";
      const q: Record<string, unknown> = {
        select: () => q,
        eq: () => q,
        order: () => q,
        limit: () => q,
        range: () => q,
        gt: (_: string, id: string) => ((after = id), q),
        then: (resolve: (r: unknown) => void) => {
          if (table !== "vendor_profiles") return resolve({ data: [{ vendor_org_id: "0001", rating: 4 }], error: null });
          db.profileReads++;
          if (db.error) return resolve({ data: null, error: db.error });
          const left = db.rows.filter((r) => r.org_id > after).sort((a, b) => a.org_id.localeCompare(b.org_id));
          return resolve({ data: left.slice(0, 1000), error: null });
        },
      };
      return q;
    },
  }),
}));

import { forgetDirectory, loadDirectory } from "./vendor-directory-data";

const MIN = 60_000;
beforeEach(() => {
  forgetDirectory();
  db.error = null;
  db.profileReads = 0;
  db.rows = Array.from({ length: 1500 }, (_, i) => ({
    org_id: String(i).padStart(4, "0"),
    business_name: `Vendor ${String(1500 - i).padStart(4, "0")}`,
    vendor_plan: i === 700 ? "featured" : "free",
  }));
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("loadDirectory", () => {
  it("reads past 1,000 rows, featured first and then by name", async () => {
    const all = (await loadDirectory())!;
    expect(all).toHaveLength(1500);
    expect(all[0]!.org_id).toBe("0700");
    expect(all[1]!.business_name).toBe("Vendor 0001");
    expect(all.find((v) => v.org_id === "0001")!.rating).toEqual({ average: 4, count: 1 });
  });

  it("reads the database once for visitors who arrive together", async () => {
    await Promise.all([loadDirectory(), loadDirectory(), loadDirectory()]);
    await loadDirectory();
    expect(db.profileReads).toBe(2); // two pages, one read
  });

  it("serves the copy it has while a newer one is read", async () => {
    await loadDirectory();
    db.rows = db.rows.slice(0, 10);
    expect(await loadDirectory(Date.now() + 2 * MIN)).toHaveLength(1500);
    await vi.waitFor(async () => expect(await loadDirectory()).toHaveLength(10));
  });

  it("waits for a new copy once the old one is too old", async () => {
    await loadDirectory();
    db.rows = db.rows.slice(0, 10);
    expect(await loadDirectory(Date.now() + 11 * MIN)).toHaveLength(10);
  });

  it("keeps the last good list when the database fails, and never a partial one", async () => {
    await loadDirectory();
    db.error = { code: "57014", message: "canceling statement due to statement timeout" };
    expect(await loadDirectory(Date.now() + 11 * MIN)).toHaveLength(1500);
  });

  it("says it failed, rather than showing an empty directory, when it has nothing", async () => {
    db.error = { code: "57014", message: "canceling statement due to statement timeout" };
    expect(await loadDirectory()).toBeNull();
    db.error = null;
    expect(await loadDirectory()).toHaveLength(1500);
  });
});
