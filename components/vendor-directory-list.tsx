"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { emptySearchPath, track } from "@/lib/events";
import { LAUNCH_CITY } from "@/lib/site";
import { type AreaId, METROS, type MetroId, isRegionWide, regionScope } from "@/lib/areas";
import { type DirectoryFilters, type DirectoryPage, type DirectoryVendor, DIRECTORY_PAGE_SIZE, directoryHref, NO_FILTERS } from "@/lib/vendor-directory";

/** How long after the last keystroke a search runs. */
const TYPING_PAUSE_MS = 300;

const TIER_LABEL: Record<number, string> = { 1: "$", 2: "$$", 3: "$$$", 4: "$$$$" };

function where(v: DirectoryVendor) {
  return isRegionWide(v.city)
    ? `Serves all of ${METROS.find((m) => m.id === regionScope(v.city))?.label ?? "Florida"}`
    : [v.city, v.region].filter(Boolean).join(", ");
}

function initials(name: string) {
  return name.replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
}

function Star({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={`${className} text-brand`} aria-hidden="true">
      <path d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9L12 2.5z" />
    </svg>
  );
}

function money(n: number) {
  return `$${n.toLocaleString("en-US")}`;
}

/**
 * The directory's filters and one page of results.
 *
 * Filtering happens on the server (lib/vendor-directory.ts). Changing a filter
 * changes the address, and the page comes back with the matching vendors, so a
 * search can be bookmarked and shared and Back returns to it.
 */
export default function VendorDirectoryList({ result }: { result: DirectoryPage }) {
  const { filters, spotlight, vendors: visible, types, metros, areas: areaChips } = result;
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // What was last asked for. While that loads the menus show it, and a second
  // change builds on it, so picking a type and then a metro keeps both.
  const [wanted, setWanted] = useState(filters);
  const current = pending ? wanted : filters;
  const { type: category, metro, area } = current;

  // The box is ahead of the address while someone types. When the address
  // changes for another reason (Back, Clear filters), the box follows it.
  const [query, setQuery] = useState(filters.q);
  const sent = useRef(filters.q);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (filters.q === sent.current) return;
    sent.current = filters.q;
    setQuery(filters.q);
  }, [filters.q]);
  // What couples look for and we don't have, for /admin/analytics.
  const nothingFor = result.matching === 0 ? filters.q : "";
  useEffect(() => {
    const path = emptySearchPath(nothingFor);
    if (path) track("search_empty", path);
  }, [nothingFor]);
  const stopTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => stopTimer, []);

  /** Applies a change on top of the current filters, back at page 1. */
  const apply = (change: Partial<DirectoryFilters>, how: "push" | "replace" = "push") => {
    stopTimer();
    const next = { ...current, q: query, page: 1, ...change };
    next.q = next.q.trim();
    sent.current = next.q;
    setWanted(next);
    startTransition(() => router[how](directoryHref(next), { scroll: false }));
  };

  const type = (value: string) => {
    setQuery(value);
    stopTimer();
    // Replaces, so Back leaves the search rather than undoing it by letters.
    timer.current = setTimeout(() => apply({ q: value }, "replace"), TYPING_PAUSE_MS);
  };

  const clearAll = () => {
    setQuery("");
    apply(NO_FILTERS);
  };

  const anyFilter = Boolean(current.q || category || metro || area);

  return (
    <>
      {/* AI matchmaker */}
      <Link
        href="/planner"
        className="group flex flex-col gap-3 rounded-3xl border border-brand/20 bg-brand-wash p-5 transition-colors hover:border-brand/50 sm:flex-row sm:items-center sm:justify-between"
      >
        <span>
          <span className="flex items-center gap-2 text-sm font-semibold text-brand-text">
            <span aria-hidden>✦</span> Not sure who to book first?
          </span>
          <span className="mt-1 block text-sm leading-relaxed text-ink-soft">
            Tell the AI planner your style, guest count and venue, and it will suggest which vendors to book and when.
          </span>
        </span>
        <span className="inline-flex shrink-0 items-center justify-center gap-1.5 self-start rounded-full bg-gradient-to-r from-brand-btn to-brand-btn-dark px-5 py-2.5 text-sm font-semibold text-white sm:self-auto">
          ✦ Match me with AI
        </span>
      </Link>

      {/* Search, type and location */}
      <form
        role="search"
        action="/vendors"
        onSubmit={(e) => {
          e.preventDefault();
          apply({}, "replace");
        }}
        className="mt-5 flex flex-col gap-2 lg:flex-row lg:items-center"
      >
        <label className="flex flex-1 items-center gap-3 rounded-full border border-stone-2 bg-white px-4 shadow-sm focus-within:border-brand">
          <svg aria-hidden viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4 shrink-0 text-ink-soft/70">
            <circle cx="9" cy="9" r="6" />
            <path d="m17 17-3.5-3.5" strokeLinecap="round" />
          </svg>
          <input
            type="search"
            name="q"
            maxLength={100}
            value={query}
            onChange={(e) => type(e.target.value)}
            placeholder={`Search vendor name, style or specialty, e.g. 'photographer in ${LAUNCH_CITY}'`}
            aria-label="Search vendors"
            className="w-full bg-transparent py-3 text-sm text-ink outline-none placeholder:text-ink-soft/70"
          />
        </label>

        {/*
          A select rather than a row of chips. With three metros the chips fit;
          with seven they overflowed, and every chip added narrowed the search
          field. Styled as a pill so it reads as one more filter. Native, so
          keyboard and screen-reader behaviour and the mobile picker come free.
        */}
        <div className="grid grid-cols-2 gap-2 lg:flex lg:shrink-0">
        {/*
          Vendor type is a select too. With 30-odd types, from Venue to
          Cigar roller, a chip row became a long sideways scroll that hid most
          of them. Each option carries how many listings it would show, given
          the location and search already chosen.
        */}
        {types.options.length > 0 && (
          <div className={`relative ${metros.options.length > 0 ? "" : "col-span-2"}`}>
            <select
              aria-label="Vendor type"
              name="type"
              value={category ?? ""}
              onChange={(e) => apply({ type: e.target.value || null })}
              className={`w-full cursor-pointer appearance-none truncate rounded-full border py-3 pl-4 pr-10 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-brand lg:w-56 ${
                category ? "border-ink bg-ink text-white" : "border-stone-2 bg-white text-ink"
              }`}
            >
              <option value="">All types ({types.all})</option>
              {types.options.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label} ({c.count})
                </option>
              ))}
            </select>
            <svg
              aria-hidden
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className={`pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 ${category ? "text-white" : "text-ink-soft/70"}`}
            >
              <path d="m6 8 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        )}

        {metros.options.length > 0 && (
          <div className={`relative ${types.options.length > 0 ? "" : "col-span-2"}`}>
            <select
              aria-label="Metro"
              name="metro"
              value={metro ?? ""}
              // The area belongs to the metro, so a new metro drops it.
              onChange={(e) => apply({ metro: (e.target.value || null) as MetroId | null, area: null })}
              className={`w-full cursor-pointer appearance-none rounded-full border py-3 pl-4 pr-10 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-brand lg:w-52 ${
                metro ? "border-ink bg-ink text-white" : "border-stone-2 bg-white text-ink"
              }`}
            >
              <option value="">Anywhere ({metros.any})</option>
              {metros.options.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} ({m.count})
                </option>
              ))}
            </select>
            <svg
              aria-hidden
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className={`pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 ${metro ? "text-white" : "text-ink-soft/70"}`}
            >
              <path d="m6 8 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        )}
        </div>
      </form>

      {areaChips.length > 0 && (
        <div role="group" aria-label="Area" className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-[13px] text-ink-soft/70">Narrow to</span>
          {[{ id: null as AreaId | null, label: "All areas" }, ...areaChips].map((a) => (
            <button
              key={a.id ?? "all"}
              type="button"
              onClick={() => apply({ area: a.id === area ? null : a.id })}
              aria-pressed={a.id === area}
              className={`whitespace-nowrap rounded-full border px-3 py-1 text-[13px] transition-colors ${
                a.id === area
                  ? "border-ink bg-ink text-white"
                  : "border-stone-2 bg-white text-ink-soft/80 hover:border-brand hover:text-brand-text"
              }`}
            >
              {a.label}
            </button>
          ))}
        </div>
      )}

      {/* Spotlight: Featured vendors, as large cards */}
      {spotlight.length > 0 && (
        <section className="mt-10" aria-labelledby="spotlight-heading">
          <div className="flex items-end justify-between gap-3">
            <h2 id="spotlight-heading" className="flex items-center gap-2.5 text-2xl font-medium text-ink">
              <span className="h-6 w-1 rounded-full bg-brand" aria-hidden /> Spotlight
            </h2>
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft/70">Featured vendors</span>
          </div>
          <div className="mt-4 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {spotlight.map((v) => (
              <article key={v.org_id} className="overflow-hidden rounded-3xl border border-stone-2 bg-white shadow-card">
                <Link href={`/v/${v.org_id}`} className="group relative block aspect-[4/3] overflow-hidden bg-brand-soft">
                  {v.cover_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={v.cover_url} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center bg-gradient-to-br from-brand-wash via-white to-brand-wash font-display text-5xl font-light tracking-widest text-brand-text/70">
                      {initials(v.business_name)}
                    </span>
                  )}
                  <span className="absolute inset-0 bg-gradient-to-t from-ink/80 via-ink/10 to-transparent" />
                  <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-ink">
                    {[v.category ?? "Vendor", v.price_tier ? TIER_LABEL[v.price_tier] : null].filter(Boolean).join(" · ")}
                  </span>
                  <span className="absolute inset-x-0 bottom-0 p-4 text-white">
                    <span className="block text-xs text-white/80">{where(v)}</span>
                    <h3 className="mt-0.5 text-2xl font-medium leading-tight">{v.business_name}</h3>
                  </span>
                </Link>
                <div className="p-4">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    {v.rating ? (
                      <span className="inline-flex items-center gap-1 text-ink-soft">
                        <Star /> <b className="text-ink">{v.rating.average.toFixed(1)}</b> ({v.rating.count})
                      </span>
                    ) : (
                      <span className="text-ink-soft/70">New on Bridal Team</span>
                    )}
                    {v.packages_from != null && (
                      <span className="text-ink-soft">
                        From <b className="text-ink">{money(v.packages_from)}</b>
                      </span>
                    )}
                  </div>
                  {v.description && <p className="mt-2 line-clamp-2 text-sm text-ink-soft/80">{v.description}</p>}
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <Link href={`/v/${v.org_id}`} className="rounded-full border border-stone-2 py-2.5 text-center text-sm font-semibold text-ink hover:border-brand">
                      View profile
                    </Link>
                    <Link href={`/v/${v.org_id}#contact`} className="rounded-full bg-gradient-to-r from-brand-btn to-brand-btn-dark py-2.5 text-center text-sm font-semibold text-white">
                      Contact
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Everyone else */}
      <div id="results" className="mt-10 scroll-mt-28 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-medium text-ink">{spotlight.length > 0 ? "All Florida wedding pros" : "Florida wedding pros"}</h2>
          <p className="mt-1 text-sm text-ink-soft/80" role="status">
            {result.matching === result.total ? `${result.total} vendors` : `${result.matching} of ${result.total} vendors`}
            {result.includesRegionWide && (
              <span> &middot; includes vendors who cover the whole area</span>
            )}
            {anyFilter && (
              <button
                type="button"
                onClick={clearAll}
                className="ml-3 font-medium text-brand-text hover:text-brand-deep"
              >
                Clear filters
              </button>
            )}
          </p>
        </div>
      </div>

      {result.matching === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-stone-2 bg-stone-4 p-10 text-center text-sm text-ink-soft/80">
          No vendors match that search. Try fewer words, or pick a type and a location above.
        </p>
      ) : (
        <ul aria-busy={pending} className={`mt-5 grid grid-cols-1 gap-3 transition-opacity md:grid-cols-2 ${pending ? "opacity-60" : ""}`}>
          {visible.map((v) => {
            const thumb = v.cover_url ?? v.logo_url;
            return (
              <li key={v.org_id}>
                <Link
                  href={`/v/${v.org_id}`}
                  className="flex h-full gap-4 rounded-2xl border border-stone-2 bg-white p-4 shadow-sm transition-colors hover:border-brand/50"
                >
                  <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-brand-wash">
                    {thumb ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={thumb} alt="" loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center font-display text-lg tracking-wider text-brand-text/70">
                        {initials(v.business_name)}
                      </span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-brand-wash px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-brand-text">
                        {v.category ?? "Vendor"}
                      </span>
                      {v.price_tier ? (
                        <span className="text-[11px] font-semibold text-ink-soft/70">{TIER_LABEL[v.price_tier]}</span>
                      ) : null}
                    </span>
                    <h3 className="mt-1 truncate text-lg font-medium leading-snug text-ink">{v.business_name}</h3>
                    {(v.city || v.region) && <span className="block truncate text-xs text-ink-soft/70">{where(v)}</span>}
                    <span className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
                      <span className="inline-flex min-w-0 items-center gap-1 text-ink-soft">
                        {v.rating ? (
                          <>
                            <Star /> <b className="text-ink">{v.rating.average.toFixed(1)}</b>
                            {v.highlight && <span className="truncate">· {v.highlight}</span>}
                          </>
                        ) : (
                          v.highlight && <span className="truncate">{v.highlight}</span>
                        )}
                      </span>
                      {v.packages_from != null && (
                        <span className="font-semibold text-brand-text">From {money(v.packages_from)}</span>
                      )}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {result.pages > 1 && <Pager result={result} />}
    </>
  );
}

const PAGER_LINK = "rounded-full border border-stone-2 bg-white px-5 py-2.5 text-sm font-semibold text-ink hover:border-brand";

/** Plain links, so every page has its own address and search engines can follow them. */
function Pager({ result }: { result: DirectoryPage }) {
  const { filters, pages, from, to, listed } = result;
  const pageHref = (page: number) => `${directoryHref({ ...filters, page })}#results`;
  return (
    <nav aria-label="Pages" className="mt-8 flex flex-col items-center gap-3">
      <p className="text-sm text-ink-soft/80">
        Showing {from}&ndash;{to} of {listed}
      </p>
      <div className="flex items-center gap-3">
        {filters.page > 1 && (
          <Link href={pageHref(filters.page - 1)} rel="prev" className={PAGER_LINK}>
            Previous
          </Link>
        )}
        <span className="text-sm text-ink-soft">
          Page {filters.page} of {pages}
        </span>
        {filters.page < pages && (
          <Link href={pageHref(filters.page + 1)} rel="next" className={PAGER_LINK}>
            Next {Math.min(DIRECTORY_PAGE_SIZE, listed - to)}
          </Link>
        )}
      </div>
    </nav>
  );
}
