/**
 * PostgREST returns at most 1,000 rows per request; page through everything.
 * The query must have a stable order, or pages can overlap and skip rows.
 */
export async function fetchAll<T>(
  query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < 20_000; from += 1000) {
    const { data, error } = await query(from, from + 999);
    if (error) throw new Error(`paged query failed: ${JSON.stringify(error)}`);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}
