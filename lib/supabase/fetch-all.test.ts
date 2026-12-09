import { describe, expect, it } from "vitest";
import { fetchAll, PAGE_SIZE } from "./fetch-all";

function fakeTable(total: number, failAt?: number) {
  const calls: [number, number][] = [];
  const page = async (from: number, to: number) => {
    calls.push([from, to]);
    if (failAt !== undefined && from >= failAt) return { data: null, error: { message: "boom" } };
    const rows = [];
    for (let i = from; i <= Math.min(to, total - 1); i++) rows.push(i);
    return { data: rows, error: null };
  };
  return { page, calls };
}

describe("fetchAll", () => {
  it("reads past the 1,000-row cap", async () => {
    const t = fakeTable(1258);
    const { data, error } = await fetchAll(t.page);
    expect(error).toBeNull();
    expect(data).toHaveLength(1258);
    expect(data[1257]).toBe(1257);
    expect(t.calls).toEqual([[0, 999], [1000, 1999]]);
  });

  it("stops after one request when there is less than a page", async () => {
    const t = fakeTable(5);
    expect((await fetchAll(t.page)).data).toHaveLength(5);
    expect(t.calls).toHaveLength(1);
  });

  it("asks once more when the table is an exact multiple of the page size", async () => {
    const t = fakeTable(PAGE_SIZE * 2);
    expect((await fetchAll(t.page)).data).toHaveLength(PAGE_SIZE * 2);
    expect(t.calls).toHaveLength(3);
  });

  it("returns the error and the rows read so far", async () => {
    const t = fakeTable(3000, 1000);
    const { data, error } = await fetchAll(t.page);
    expect(error?.message).toBe("boom");
    expect(data).toHaveLength(1000);
  });
});
