import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ result: { data: [] as { id: string }[] | null, error: null as unknown }, update: vi.fn(), eq: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/stripe", () => ({ stripe: null }));
vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: () => null }));
vi.mock("@/lib/supabase/server", () => ({
  supabaseServer: async () => ({
    from: () => ({
      update: (v: unknown) => {
        db.update(v);
        return { eq: (...a: unknown[]) => { db.eq(...a); return { select: async () => db.result }; } };
      },
    }),
  }),
}));

import { updateVendorMedia } from "./actions";

describe("updateVendorMedia", () => {
  beforeEach(() => {
    db.update.mockReset();
    db.eq.mockReset();
    db.result = { data: [{ id: "m1" }], error: null };
  });

  it("changes only the title and theme, trimmed and capped", async () => {
    expect(await updateVendorMedia("m1", ` ${"a".repeat(200)} `, " Rustic ")).toEqual({ error: null });
    expect(db.update).toHaveBeenCalledWith({ title: "a".repeat(160), theme: "Rustic" });
    expect(db.eq).toHaveBeenCalledWith("id", "m1");
  });

  it("rejects an empty title without touching the database", async () => {
    expect((await updateVendorMedia("m1", "  ", "")).error).toBe("Give it a title.");
    expect(db.update).not.toHaveBeenCalled();
  });

  it("reports an error when no row matched (someone else's photo)", async () => {
    db.result = { data: [], error: null };
    expect((await updateVendorMedia("m2", "New", "")).error).toMatch(/Couldn’t save/);
  });
});
