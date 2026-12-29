import { supabasePublic } from "@/lib/supabase";
import { fetchAll, PAGE_SIZE } from "@/lib/supabase/fetch-all";
import { publicPlan, PUBLIC_PLAN_COLUMN } from "@/lib/tiers";
import { canonicalCategory } from "@/lib/categories";
import type { DirectoryVendor } from "@/lib/vendor-directory";
import { lowestPrice, readHighlights, readPackages } from "@/lib/vendor-extras";

/**
 * The published directory, kept in memory for a short while.
 *
 * Every view of /vendors, and every vendor search by an AI assistant, used to
 * read the whole table. vendor_plan is computed per row, and offset paging
 * recomputes it for the rows it skips, so one view cost about 5,400 calls and
 * over a second of database time. Visitors get 3 seconds per query: a handful
 * arriving together timed out, and the page then showed a shortened list with
 * no sign anything was missing.
 *
 * Read with the public key, never a visitor's session, because the result is
 * shared between visitors: only published listings can be in it.
 */

/** Younger than this: served as is. */
const FRESH_MS = 60_000;
/** Younger than this: served as is while a new copy is read. Older: wait for the new one. */
const STALE_MS = 10 * 60_000;

let copy: { at: number; vendors: DirectoryVendor[] } | null = null;
let reading: Promise<DirectoryVendor[] | null> | null = null;

/**
 * Published vendors, featured first and then by name. Null when the database
 * can't be read and there is no earlier copy, so callers can say so rather
 * than claim the directory is empty.
 */
export async function loadDirectory(now = Date.now()): Promise<DirectoryVendor[] | null> {
  const age = copy ? now - copy.at : Infinity;
  if (copy && age < FRESH_MS) return copy.vendors;
  // One read at a time, however many visitors are waiting on it.
  reading ??= read().finally(() => {
    reading = null;
  });
  if (copy && age < STALE_MS) return copy.vendors;
  return (await reading) ?? copy?.vendors ?? null;
}

/** For tests. */
export function forgetDirectory() {
  copy = null;
  reading = null;
}

async function read(): Promise<DirectoryVendor[] | null> {
  try {
    const db = supabasePublic();
    const [profiles, reviews] = await Promise.all([
      readProfiles(db),
      fetchAll((from, to) => db.from("vendor_reviews").select("vendor_org_id, rating").order("id").range(from, to)),
    ]);
    // Ratings are an extra: the directory is still worth showing without them.
    if (reviews.error) console.error("directory ratings unavailable:", reviews.error.code, reviews.error.message);

    const ratings = new Map<string, { sum: number; count: number }>();
    for (const r of reviews.data) {
      if (!(r.rating >= 1 && r.rating <= 5)) continue;
      const t = ratings.get(r.vendor_org_id) ?? { sum: 0, count: 0 };
      t.sum += r.rating;
      t.count += 1;
      ratings.set(r.vendor_org_id, t);
    }

    const vendors = profiles
      .map(({ packages, highlights, vendor_plan, ...v }): DirectoryVendor => {
        const r = ratings.get(v.org_id);
        return {
          ...v,
          category: canonicalCategory(v.category),
          featured: publicPlan({ vendor_plan }) === "featured",
          packages_from: lowestPrice(readPackages(packages)),
          highlight: readHighlights(highlights)[0]?.title ?? null,
          rating: r ? { average: r.sum / r.count, count: r.count } : null,
        };
      })
      .sort(
        (a, b) =>
          Number(b.featured) - Number(a.featured) ||
          a.business_name.localeCompare(b.business_name) ||
          a.org_id.localeCompare(b.org_id),
      );
    copy = { at: Date.now(), vendors };
    return vendors;
  } catch (err) {
    console.error("vendor directory unavailable:", err);
    return null;
  }
}

/**
 * Pages by "after this id" rather than by offset, so the database never
 * recomputes rows it has already returned. A part-read list is an error, not
 * a shorter directory.
 */
async function readProfiles(db: ReturnType<typeof supabasePublic>) {
  const page = (after: string | null) => {
    const q = db
      .from("vendor_profiles")
      .select(
        `org_id, business_name, category, description, city, region, logo_url, cover_url, price_tier, packages, highlights, ${PUBLIC_PLAN_COLUMN}`,
      )
      .eq("status", "published")
      .order("org_id")
      .limit(PAGE_SIZE);
    return after ? q.gt("org_id", after) : q;
  };
  type Row = NonNullable<Awaited<ReturnType<typeof page>>["data"]>[number];
  const rows: Row[] = [];
  for (;;) {
    const { data, error } = await page(rows.at(-1)?.org_id ?? null);
    if (error) throw new Error(`${error.code}: ${error.message}`);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) return rows;
  }
}
