import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * A sitemap that throws takes the whole build down, and this one now talks to
 * Supabase. CI builds pull requests from forks with no secrets and no
 * guaranteed network egress — a property `.github/workflows/ci.yml` states
 * outright and intends to keep — so "the query failed" has to be an ordinary
 * outcome here, not an exception.
 *
 * That is the test worth having. The happy path is easy to eyeball in review;
 * the failure path is invisible until it turns a fork's pull request red for a
 * reason that has nothing to do with its diff.
 */
const select = vi.fn();
vi.mock("@/lib/supabase", () => ({
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_ANON_KEY: "anon",
  supabasePublic: () => ({
    // The vendor query is paged (lib/supabase/fetch-all.ts):
    // .eq(...).order(...).range(...). `select` receives the .eq() arguments
    // and its resolved value is the page.
    from: () => ({
      select: () => ({
        eq: (...args: unknown[]) => ({ order: () => ({ range: () => select(...args) }) }),
      }),
    }),
  }),
}));

async function urls() {
  const { default: sitemap } = await import("./sitemap");
  return (await sitemap()).map((e) => e.url);
}

beforeEach(() => {
  vi.resetModules();
  select.mockReset();
});

describe("sitemap", () => {
  it("lists each published vendor with content as its own /v/<org id> entry", async () => {
    select.mockResolvedValue({
      data: [
        { org_id: "aaa", updated_at: "2026-09-01T00:00:00Z", logo_url: "https://x/logo.png" },
        { org_id: "bbb", updated_at: null, cover_url: "https://x/cover.jpg" },
      ],
      error: null,
    });
    const found = await urls();
    expect(found).toContain("https://bridalteam.com/v/aaa");
    expect(found).toContain("https://bridalteam.com/v/bbb");
  });

  it("leaves out unclaimed listings with nothing on them", async () => {
    // Hundreds of name-category-city shells told Google the site was mostly
    // thin pages. They stay browsable, marked noindex (lib/vendor-content.ts).
    select.mockResolvedValue({
      data: [
        { org_id: "empty", updated_at: null, description: null, logo_url: null, cover_url: null },
        {
          org_id: "full",
          updated_at: null,
          description: "Documentary wedding photography across Broward and Palm Beach since 2014.",
        },
      ],
      error: null,
    });
    const found = await urls();
    expect(found).not.toContain("https://bridalteam.com/v/empty");
    expect(found).toContain("https://bridalteam.com/v/full");
  });

  it("doesn't claim the static pages changed just now", async () => {
    select.mockResolvedValue({ data: [], error: null });
    const { default: sitemap } = await import("./sitemap");
    const home = (await sitemap()).find((e) => e.url === "https://bridalteam.com/");
    expect(home?.lastModified).toBeUndefined();
  });

  it("still carries the static marketing routes alongside them", async () => {
    select.mockResolvedValue({ data: [], error: null });
    const found = await urls();
    expect(found).toContain("https://bridalteam.com/");
    expect(found).toContain("https://bridalteam.com/guides");
    expect(found).toContain("https://bridalteam.com/wedding-website");
    expect(found).toContain("https://bridalteam.com/wedding-budget-calculator");
    expect(found).toContain("https://bridalteam.com/wedding-rsvp");
    expect(found).toContain("https://bridalteam.com/wedding-seating-chart");
    expect(found).toContain("https://bridalteam.com/wedding-checklist");
    // /for-vendors is the recruitment pitch, not the directory. It has real
    // content with zero vendors signed up, so it is never gated.
    expect(found).toContain("https://bridalteam.com/for-vendors");
  });

  /**
   * The two gated routes.
   *
   * Hiding a tab in the header while still handing the same empty page to
   * Google does half the job and looks like the whole job, which is precisely
   * the kind of thing that survives review. These assert both directions, so
   * the gate cannot quietly stop working and cannot outlive the content it is
   * there to hide.
   */
  it("omits /vendors and /community while their flags are off", async () => {
    select.mockResolvedValue({ data: [], error: null });
    const found = await urls();
    expect(found).not.toContain("https://bridalteam.com/vendors");
    expect(found).not.toContain("https://bridalteam.com/community");
  });

  it("includes them once their flags are on", async () => {
    vi.stubEnv("NEXT_PUBLIC_SHOW_VENDOR_DIRECTORY", "true");
    vi.stubEnv("NEXT_PUBLIC_SHOW_COMMUNITY", "true");
    select.mockResolvedValue({ data: [], error: null });
    const found = await urls();
    expect(found).toContain("https://bridalteam.com/vendors");
    expect(found).toContain("https://bridalteam.com/community");
    vi.unstubAllEnvs();
  });

  it("keeps vendor listings with content even with the directory tab hidden", async () => {
    // A filled-in listing is real content and the one thing a free listing
    // actually buys a vendor, so it goes to Google whatever the index page is
    // doing. Gating these too would quietly renege on the outreach pitch in
    // VENDOR-OUTREACH.md.
    select.mockResolvedValue({
      data: [{ org_id: "aaa", updated_at: null, logo_url: "https://x/logo.png" }],
      error: null,
    });
    const found = await urls();
    expect(found).not.toContain("https://bridalteam.com/vendors");
    expect(found).toContain("https://bridalteam.com/v/aaa");
  });

  it("degrades to the static routes when Supabase returns an error", async () => {
    select.mockResolvedValue({ data: null, error: { code: "PGRST301", message: "no" } });
    const found = await urls();
    expect(found).toContain("https://bridalteam.com/");
    expect(found.some((u) => u.includes("/v/"))).toBe(false);
  });

  it("degrades to the static routes when the request throws outright", async () => {
    // What an unreachable Supabase looks like: a rejected fetch, not an error
    // field. This is the shape CI would hit with no egress.
    select.mockRejectedValue(new Error("fetch failed"));
    const found = await urls();
    expect(found).toContain("https://bridalteam.com/");
    expect(found.some((u) => u.includes("/v/"))).toBe(false);
  });

  it("never emits a draft listing's URL", async () => {
    // Belt and braces: RLS already hides drafts from the publishable key, so a
    // draft cannot reach this code. The filter is still asserted, because the
    // cost of it silently going missing is a vendor's unfinished page being
    // handed to Google.
    select.mockResolvedValue({ data: [], error: null });
    expect((await urls()).some((u) => u.includes("/v/"))).toBe(false);
    expect(select).toHaveBeenCalledWith("status", "published");
  });
});
