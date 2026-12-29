import {
  AREAS,
  type AreaId,
  METROS,
  type MetroId,
  areasPresent,
  isRegionWide,
  matchesArea,
  matchesMetro,
  metrosPresent,
} from "@/lib/areas";
import { sortCategories } from "@/lib/categories";
import { buildSearch } from "@/lib/vendor-search";

/**
 * One page of the vendor directory, worked out on the server.
 *
 * /vendors used to send every listing to the browser and filter there. At
 * 2,392 vendors that was 3 MB of HTML and, on a phone, 341 screens of cards.
 * The filters now live in the address (?q=&type=&metro=&area=&page=) and the
 * browser gets only the cards it shows.
 */

export interface DirectoryVendor {
  org_id: string;
  business_name: string;
  category: string | null;
  description: string | null;
  city: string | null;
  region: string | null;
  logo_url: string | null;
  cover_url: string | null;
  featured?: boolean;
  /** 1-4 ($ to $$$$), from the vendor's profile. */
  price_tier?: number | null;
  /** Lowest package starting price in USD. */
  packages_from?: number | null;
  /** The vendor's first highlight, e.g. "Bilingual". */
  highlight?: string | null;
  rating?: { average: number; count: number } | null;
}

/** Vendors listed per page. */
export const DIRECTORY_PAGE_SIZE = 24;
/** Featured vendors shown as large spotlight cards above the first page. */
export const SPOTLIGHT_MAX = 3;
const MAX_QUERY = 100;

export interface DirectoryFilters {
  q: string;
  type: string | null;
  metro: MetroId | null;
  area: AreaId | null;
  page: number;
}

export const NO_FILTERS: DirectoryFilters = { q: "", type: null, metro: null, area: null, page: 1 };

export interface FilterOption<Id extends string> {
  id: Id;
  label: string;
  count: number;
}

export interface DirectoryPage {
  /** What was actually applied: unknown values are dropped, the page is in range. */
  filters: DirectoryFilters;
  /** Every published vendor. */
  total: number;
  /** Vendors matching the filters, spotlight included. */
  matching: number;
  pages: number;
  spotlight: DirectoryVendor[];
  vendors: DirectoryVendor[];
  /** Position of the first and last listed vendor among those outside the spotlight. */
  from: number;
  to: number;
  listed: number;
  /** True when a location filter let in vendors who cover the whole region. */
  includesRegionWide: boolean;
  types: { all: number; options: FilterOption<string>[] };
  metros: { any: number; options: FilterOption<MetroId>[] };
  areas: { id: AreaId; label: string }[];
}

type Params = Record<string, string | string[] | undefined>;

/** Reads the filters from the address. Anything unrecognised is ignored. */
export function readFilters(params: Params): DirectoryFilters {
  const one = (k: string) => {
    const v = params[k];
    return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
  };
  const metro = METROS.find((m) => m.id === one("metro"))?.id ?? null;
  // An area belongs to a metro. Without the match, a Broward filter could
  // survive into Orlando and return nothing.
  const area = AREAS.find((a) => a.id === one("area") && a.metro === metro)?.id ?? null;
  const page = Number(one("page"));
  return {
    q: one("q").slice(0, MAX_QUERY),
    type: one("type") || null,
    metro,
    area,
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

/** The address for a set of filters, leaving out whatever isn't set. */
export function directoryHref(f: DirectoryFilters): string {
  const p = new URLSearchParams();
  if (f.q.trim()) p.set("q", f.q.trim());
  if (f.type) p.set("type", f.type);
  if (f.metro) p.set("metro", f.metro);
  if (f.metro && f.area) p.set("area", f.area);
  if (f.page > 1) p.set("page", String(f.page));
  const s = p.toString();
  return s ? `/vendors?${s}` : "/vendors";
}

/**
 * Filters and pages the directory. `vendors` must already be in display order
 * (featured first, then by name).
 *
 * Each menu is counted with every filter except its own, so the number beside
 * an option is always the number of vendors picking it would show.
 */
export function directoryPage(vendors: readonly DirectoryVendor[], wanted: DirectoryFilters): DirectoryPage {
  const categories = sortCategories(vendors.map((v) => v.category));
  // Only what something is actually in, so no option leads to an empty page.
  const type = wanted.type && categories.includes(wanted.type) ? wanted.type : null;
  const { metro, area, q } = wanted;

  const found = q ? vendors.filter(buildSearch(q, categories)) : vendors;
  const inPlace = (v: DirectoryVendor) => (!metro || matchesMetro(v.city, metro)) && (!area || matchesArea(v.city, area));
  const inType = (v: DirectoryVendor) => !type || v.category === type;

  const nearby = found.filter(inPlace);
  const typeCounts = new Map<string, number>();
  for (const v of nearby) if (v.category) typeCounts.set(v.category, (typeCounts.get(v.category) ?? 0) + 1);

  const ofType = found.filter(inType);
  const matching = nearby.filter(inType);

  const cities = vendors.map((v) => v.city);
  const present = metrosPresent(cities);
  const areaIds = metro ? areasPresent(cities, metro) : [];

  const spotlight = matching.filter((v) => v.featured).slice(0, SPOTLIGHT_MAX);
  const spotIds = new Set(spotlight.map((v) => v.org_id));
  const list = matching.filter((v) => !spotIds.has(v.org_id));
  const pages = Math.max(1, Math.ceil(list.length / DIRECTORY_PAGE_SIZE));
  const page = Math.min(wanted.page, pages);
  const start = (page - 1) * DIRECTORY_PAGE_SIZE;
  const shown = list.slice(start, start + DIRECTORY_PAGE_SIZE);

  return {
    filters: { q, type, metro, area, page },
    total: vendors.length,
    matching: matching.length,
    pages,
    spotlight: page === 1 ? spotlight : [],
    vendors: shown,
    from: shown.length ? start + 1 : 0,
    to: start + shown.length,
    listed: list.length,
    includesRegionWide: Boolean(metro || area) && matching.some((v) => isRegionWide(v.city)),
    types: {
      all: nearby.length,
      options: categories.map((c) => ({ id: c, label: c, count: typeCounts.get(c) ?? 0 })),
    },
    metros: {
      any: ofType.length,
      options: METROS.filter((m) => present.includes(m.id)).map((m) => ({
        id: m.id,
        label: m.label,
        count: ofType.filter((v) => matchesMetro(v.city, m.id)).length,
      })),
    },
    areas: AREAS.filter((a) => areaIds.includes(a.id)).map(({ id, label }) => ({ id, label })),
  };
}
