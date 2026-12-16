import { describe, expect, it, vi, beforeEach } from "vitest";
import { NextResponse } from "next/server";

/**
 * A small stand-in for the service-role client: query builders record their
 * filters and resolve to whatever the test queued for that table + operation.
 */
type Op = "select" | "insert" | "update" | "delete";
const results = new Map<string, unknown[]>();
const calls: { table: string; op: Op; values?: unknown; filters: [string, unknown][] }[] = [];
const queue = (table: string, op: Op, value: unknown) => results.set(`${table}:${op}`, [...(results.get(`${table}:${op}`) ?? []), value]);

function builder(table: string) {
  const call = { table, op: "select" as Op, values: undefined as unknown, filters: [] as [string, unknown][] };
  const resolve = () => {
    calls.push(call);
    const list = results.get(`${table}:${call.op}`) ?? [];
    return Promise.resolve(list.length ? list.shift() : { data: null, error: null });
  };
  const b: Record<string, unknown> = {};
  for (const m of ["select", "eq", "neq", "in", "order", "limit"]) {
    b[m] = (...args: unknown[]) => {
      if (m === "eq" || m === "neq") call.filters.push([String(args[0]), args[1]]);
      return b;
    };
  }
  b.insert = (v: unknown) => ((call.op = "insert"), (call.values = v), b);
  b.update = (v: unknown) => ((call.op = "update"), (call.values = v), b);
  b.delete = () => ((call.op = "delete"), b);
  b.single = resolve;
  b.maybeSingle = resolve;
  b.then = (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => resolve().then(ok, bad);
  return b;
}

const download = vi.fn();
const upload = vi.fn();
const list = vi.fn();
const remove = vi.fn();
const admin = {
  from: (t: string) => builder(t),
  storage: {
    from: (bucket: string) => ({
      download: (p: string) => download(bucket, p),
      upload: (p: string, f: unknown, o: unknown) => upload(bucket, p, f, o),
      list: (folder: string, o: unknown) => list(bucket, folder, o),
      remove: (paths: string[]) => remove(bucket, paths),
      getPublicUrl: (p: string) => ({ data: { publicUrl: `https://cdn.example/${bucket}/${p}` } }),
      createSignedUrls: async (paths: string[]) => ({ data: paths.map((p) => ({ path: p, signedUrl: `signed:${p}` })) }),
    }),
  },
};

let authorized = true;
vi.mock("@/lib/admin-auth", () => ({
  adminGuard: async () => (authorized ? admin : NextResponse.json({ error: "Not authorized." }, { status: 401 })),
  adminUsername: async () => "kebson",
}));
const sendEmail = vi.fn();
vi.mock("@/lib/email", async (orig) => ({ ...(await orig<typeof import("@/lib/email")>()), sendEmail: (...a: unknown[]) => sendEmail(...a) }));

import { GET, POST } from "./route";

const ID = "10000000-0000-0000-0000-000000000001";
const STORY_ID = "20000000-0000-0000-0000-000000000002";
const USER = "30000000-0000-0000-0000-000000000003";

const row = (over: Record<string, unknown> = {}) => ({
  id: ID,
  contact_email: "ana@example.com",
  couple_names: "Ana & Ben",
  wedding_date: "2024-05-04",
  city: "Miami",
  venue: "Vizcaya",
  title: null,
  story: "Our story.",
  photographer: "Lens & Light",
  vendors: [],
  video_url: null,
  photos: [
    { path: `${USER}/f/a.webp`, alt: "Cover", width: 2400, height: 1600 },
    { path: `${USER}/f/b.jpg`, alt: "Rings" },
  ],
  consent_at: "2026-12-01T00:00:00Z",
  status: "pending",
  review_note: null,
  reviewed_at: null,
  reviewed_by: null,
  created_at: "2026-12-01T00:00:00Z",
  real_wedding_id: null,
  ...over,
});

const post = (body: unknown) =>
  new Request("https://bridalteam.com/api/admin/real-weddings", { method: "POST", body: JSON.stringify(body) });

beforeEach(() => {
  results.clear();
  calls.length = 0;
  download.mockReset().mockImplementation(async () => ({ data: new Blob(["x"], { type: "image/webp" }), error: null }));
  upload.mockReset().mockResolvedValue({ error: null });
  list.mockReset().mockResolvedValue({ data: [{ name: "01.webp" }, { name: "02.jpg" }], error: null });
  remove.mockReset().mockResolvedValue({ data: [], error: null });
  sendEmail.mockReset().mockResolvedValue({ sent: true });
  authorized = true;
});

describe("/api/admin/real-weddings", () => {
  it("requires an admin", async () => {
    authorized = false;
    expect((await GET(new Request("https://bridalteam.com/api/admin/real-weddings"))).status).toBe(401);
    expect((await POST(post({ id: ID, action: "decline", reason: "x" }))).status).toBe(401);
  });

  it("lists submissions with signed photo links and a suggested address", async () => {
    queue("real_wedding_submissions", "select", { data: [row()], error: null });
    queue("real_wedding_submissions", "select", { data: [], error: null });
    const body = await (await GET(new Request("https://bridalteam.com/api/admin/real-weddings"))).json();
    expect(body.submissions[0].photos[0].signed_url).toBe(`signed:${USER}/f/a.webp`);
    expect(body.submissions[0].suggested_slug).toBe("ana-and-ben-miami-2024");
    expect(body.submissions[0].suggested_title).toBe("Ana & Ben at Vizcaya");
    expect(body.submissions[0]).not.toHaveProperty("consent_at");
  });

  it("rejects unknown actions and ids", async () => {
    expect((await POST(post({ id: "nope", action: "accept" }))).status).toBe(400);
    expect((await POST(post({ id: ID, action: "archive" }))).status).toBe(400);
  });

  it("needs a reason to decline, then emails it to the couple", async () => {
    queue("real_wedding_submissions", "select", { data: row(), error: null });
    expect((await POST(post({ id: ID, action: "decline", reason: " " }))).status).toBe(400);

    queue("real_wedding_submissions", "select", { data: row(), error: null });
    const res = await POST(post({ id: ID, action: "decline", reason: "We need the photographer's <b>credit</b>." }));
    expect(await res.json()).toEqual({ ok: true, action: "decline", emailed: true });
    const update = calls.find((c) => c.op === "update")!;
    expect(update.values).toMatchObject({ status: "declined", reviewed_by: "kebson" });
    expect(sendEmail.mock.calls[0][0].to).toBe("ana@example.com");
    expect(sendEmail.mock.calls[0][0].html).toContain("&lt;b&gt;credit&lt;/b&gt;");
  });

  it("accepts: copies photos to the public bucket, cover first, and saves a draft with the consent", async () => {
    queue("real_wedding_submissions", "select", { data: row(), error: null });
    queue("real_weddings", "select", { count: 0, data: null, error: null });
    queue("real_weddings", "insert", { data: { id: STORY_ID }, error: null });
    const res = await POST(post({ id: ID, action: "accept", slug: "ana-and-ben-miami-2024", title: "Vizcaya vows", publish: false }));
    expect(await res.json()).toMatchObject({ ok: true, action: "accept", slug: "ana-and-ben-miami-2024", published: false, emailed: false });

    expect(upload.mock.calls.map((c) => [c[0], c[1]])).toEqual([
      ["real-weddings", "ana-and-ben-miami-2024/01.webp"],
      ["real-weddings", "ana-and-ben-miami-2024/02.jpg"],
    ]);
    const insert = calls.find((c) => c.table === "real_weddings" && c.op === "insert")!.values as Record<string, unknown>;
    expect(insert).toMatchObject({
      title: "Vizcaya vows",
      status: "draft",
      published_at: null,
      consent_confirmed_at: "2026-12-01T00:00:00Z",
      cover_url: "https://cdn.example/real-weddings/ana-and-ben-miami-2024/01.webp",
      photos: [{ url: "https://cdn.example/real-weddings/ana-and-ben-miami-2024/02.jpg", alt: "Rings" }],
    });
    const mark = calls.find((c) => c.table === "real_wedding_submissions" && c.op === "update")!;
    expect(mark.values).toMatchObject({ status: "accepted", real_wedding_id: STORY_ID });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("won't reuse a taken address or accept twice", async () => {
    queue("real_wedding_submissions", "select", { data: row(), error: null });
    queue("real_weddings", "select", { count: 1, data: null, error: null });
    expect((await POST(post({ id: ID, action: "accept", slug: "ana-and-ben-miami-2024" }))).status).toBe(409);
    expect(upload).not.toHaveBeenCalled();

    queue("real_wedding_submissions", "select", { data: row({ status: "accepted" }), error: null });
    expect((await POST(post({ id: ID, action: "accept", slug: "x" }))).status).toBe(409);
  });

  it("publishes an accepted draft and tells the couple", async () => {
    queue("real_wedding_submissions", "select", { data: row({ status: "accepted", real_wedding_id: STORY_ID }), error: null });
    queue("real_weddings", "update", { data: { slug: "ana-and-ben-miami-2024", title: "Vizcaya vows" }, error: null });
    const res = await POST(post({ id: ID, action: "publish" }));
    expect(await res.json()).toEqual({ ok: true, action: "publish", slug: "ana-and-ben-miami-2024", emailed: true });
    const update = calls.find((c) => c.table === "real_weddings" && c.op === "update")!;
    expect(update.filters).toEqual(expect.arrayContaining([["id", STORY_ID], ["status", "draft"]]));
    expect(sendEmail.mock.calls[0][0].html).toContain("/real-weddings/ana-and-ben-miami-2024");
  });

  describe("delete", () => {
    it("removes a pending submission and its original photos", async () => {
      queue("real_wedding_submissions", "select", { data: row(), error: null });
      const res = await POST(post({ id: ID, action: "delete" }));
      expect(await res.json()).toEqual({ ok: true, action: "delete", slug: null, was_published: false });
      expect(remove.mock.calls).toEqual([["real-wedding-submissions", [`${USER}/f/a.webp`, `${USER}/f/b.jpg`]]]);
      expect(list).not.toHaveBeenCalled();
      const del = calls.filter((c) => c.op === "delete");
      expect(del.map((c) => [c.table, c.filters])).toEqual([["real_wedding_submissions", [["id", ID]]]]);
      expect(sendEmail).not.toHaveBeenCalled();
    });

    it("also takes down the story made from it, and its public photos", async () => {
      queue("real_wedding_submissions", "select", { data: row({ status: "accepted", real_wedding_id: STORY_ID }), error: null });
      queue("real_weddings", "select", { data: { id: STORY_ID, slug: "ana-and-ben-miami-2024", status: "published" }, error: null });
      const res = await POST(post({ id: ID, action: "delete" }));
      expect(await res.json()).toEqual({ ok: true, action: "delete", slug: "ana-and-ben-miami-2024", was_published: true });
      expect(list).toHaveBeenCalledWith("real-weddings", "ana-and-ben-miami-2024", { limit: 100 });
      expect(remove.mock.calls[0]).toEqual(["real-weddings", ["ana-and-ben-miami-2024/01.webp", "ana-and-ben-miami-2024/02.jpg"]]);
      expect(remove.mock.calls[1][0]).toBe("real-wedding-submissions");
      const del = calls.filter((c) => c.op === "delete");
      expect(del.map((c) => [c.table, c.filters])).toEqual([
        ["real_weddings", [["id", STORY_ID]]],
        ["real_wedding_submissions", [["id", ID]]],
      ]);
    });

    it("deletes no rows if the photos can't be removed, so it can be retried", async () => {
      queue("real_wedding_submissions", "select", { data: row(), error: null });
      remove.mockResolvedValue({ data: null, error: { message: "storage down" } });
      expect((await POST(post({ id: ID, action: "delete" }))).status).toBe(500);
      expect(calls.filter((c) => c.op === "delete")).toEqual([]);
    });

    it("requires an admin and an existing submission", async () => {
      authorized = false;
      expect((await POST(post({ id: ID, action: "delete" }))).status).toBe(401);
      authorized = true;
      expect((await POST(post({ id: ID, action: "delete" }))).status).toBe(404);
      expect(remove).not.toHaveBeenCalled();
    });
  });
});
