/**
 * Reads every row of a query, a page at a time.
 *
 * PostgREST (and so supabase-js) returns at most 1,000 rows per request
 * unless asked for a range, and it truncates silently: no error, no flag.
 * That is how the public directory stopped at exactly 1,000 vendors, at
 * "Surfside Florist", with every listing after S missing from /vendors, the
 * home page count, the sitemap, llms.txt and the AI vendor search.
 *
 * `page(from, to)` must build the same query each time with `.range(from, to)`
 * and a total, stable order (end on a unique column such as org_id), or rows
 * can repeat or go missing between pages.
 *
 * Returns the first error instead of throwing, like a single supabase-js call,
 * so callers keep their existing error handling.
 */
export const PAGE_SIZE = 1000;

type Page<T> = PromiseLike<{ data: T[] | null; error: { code?: string; message: string } | null }>;

export async function fetchAll<T>(
  page: (from: number, to: number) => Page<T>,
  { maxRows = 50_000 }: { maxRows?: number } = {},
): Promise<{ data: T[]; error: { code?: string; message: string } | null }> {
  const rows: T[] = [];
  for (let from = 0; from < maxRows; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) return { data: rows, error };
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) break;
  }
  return { data: rows, error: null };
}
