import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { HOME_COUNTS_SINCE, homeStats } from "./home-stats";

function db(rows: Record<string, (string | null)[]>, fail = false) {
  const gte = vi.fn();
  const from = () => {
    let name = "";
    const q = {
      select: () => q,
      eq: (col: string, v: string) => ((name = col === "name" ? v : name), q),
      gte: (...a: unknown[]) => (gte(...a), q),
      order: () => q,
      range: async (a: number, b: number) =>
        fail ? { data: null, error: { code: "X", message: "no" } } : { data: (rows[name] ?? []).slice(a, b + 1).map((visit_id) => ({ visit_id })), error: null },
    };
    return q;
  };
  return { client: { from } as unknown as SupabaseClient, gte };
}

describe("homeStats", () => {
  it("counts visits, not taps, and starts when the counts went live", async () => {
    const { client, gte } = db({ page_view: ["a", "a", "b", null], date_picked: ["a", "a"], date_guessed: ["b"], timeline_save: ["a"] });
    expect(await homeStats(client, 30, Date.parse("2027-01-02T00:00:00Z"))).toEqual({ visits: 3, picked: 1, guessed: 1, saved: 1 });
    expect(gte).toHaveBeenCalledWith("created_at", HOME_COUNTS_SINCE);
  });

  it("returns null rather than zeros when a read fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await homeStats(db({}, true).client, 7)).toBeNull();
  });
});
