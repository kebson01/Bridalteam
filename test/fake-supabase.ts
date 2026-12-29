import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * A small in-memory stand-in for the service-role client: enough of PostgREST
 * (filters, order, range, the 1,000-row cap, count, single rows) to test logic
 * that reads and writes several tables. `fail` makes one table's reads or
 * writes error.
 */
type Row = Record<string, unknown>;
export type FakeTables = Record<string, Row[]>;

const get = (r: Row, key: string): unknown => {
  const [col, sub] = key.split("->>");
  return sub ? (r[col] as Row | null | undefined)?.[sub] : r[col];
};

export function fakeSupabase(tables: FakeTables, fail: { table: string; op: string }[] = []) {
  let nextId = 1;
  const from = (table: string) => {
    let op = "select";
    let payload: Row = {};
    let head = false;
    let sort: { key: string; asc: boolean } | null = null;
    let window: [number, number] = [0, 999];
    const tests: ((r: Row) => boolean)[] = [];
    const where = (t: (r: Row) => boolean) => (tests.push(t), b);

    const run = () => {
      if (fail.some((f) => f.table === table && f.op === op)) return { data: null, count: null, error: { code: "XX", message: "fake failure" } };
      const all = (tables[table] ??= []);
      if (op === "insert") {
        const row = { id: `00000000-0000-4000-8000-${String(nextId++).padStart(12, "0")}`, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...(table === "vendor_claim_requests" ? { status: "pending", auto: false } : {}), ...payload };
        all.push(row);
        return { data: [row], count: null, error: null };
      }
      let rows = all.filter((r) => tests.every((t) => t(r)));
      if (op === "update") rows.forEach((r) => Object.assign(r, payload));
      if (op === "delete") tables[table] = all.filter((r) => !rows.includes(r));
      const count = rows.length;
      if (sort) {
        const { key, asc } = sort;
        rows = [...rows].sort((x, y) => (String(x[key]) < String(y[key]) ? -1 : 1) * (asc ? 1 : -1));
      }
      return { data: head ? null : rows.slice(window[0], window[1] + 1).map((r) => ({ ...r })), count, error: null };
    };
    const one = () => {
      const r = run();
      return Promise.resolve({ ...r, data: r.data?.[0] ?? null });
    };

    const b = {
      select: (_c?: string, o?: { head?: boolean }) => ((head = Boolean(o?.head)), b),
      insert: (p: Row) => ((op = "insert"), (payload = p), b),
      update: (p: Row) => ((op = "update"), (payload = p), b),
      delete: () => ((op = "delete"), b),
      eq: (k: string, v: unknown) => where((r) => get(r, k) === v),
      neq: (k: string, v: unknown) => where((r) => get(r, k) !== v),
      is: (k: string, v: null) => where((r) => (get(r, k) ?? null) === v),
      not: (k: string) => where((r) => (get(r, k) ?? null) !== null),
      in: (k: string, v: unknown[]) => where((r) => v.includes(get(r, k))),
      gte: (k: string, v: string) => where((r) => String(get(r, k)) >= v),
      ilike: (k: string, v: string) => where((r) => String(get(r, k) ?? "").toLowerCase().includes(v.replace(/%/g, "").toLowerCase())),
      order: (key: string, o?: { ascending?: boolean }) => ((sort ??= { key, asc: o?.ascending !== false }), b),
      limit: (n: number) => ((window = [0, Math.min(n, 1000) - 1]), b),
      range: (x: number, y: number) => ((window = [x, Math.min(y, x + 999)]), b),
      single: one,
      maybeSingle: one,
      then: (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve().then(run).then(ok, bad),
    };
    return b;
  };
  return { from } as unknown as SupabaseClient;
}
