import type { Metadata } from "next";
import Link from "next/link";
import VendorDirectoryHeader from "@/components/vendor-directory-header";
import RecommendVendor from "@/components/recommend-vendor";
import VendorDirectoryList from "@/components/vendor-directory-list";
import { supabaseServer } from "@/lib/supabase/server";
import { pageMetadata } from "@/lib/site";
import JsonLd from "@/components/json-ld";
import { vendorItemListSchema } from "@/lib/structured-data";
import { hasIndexableContent } from "@/lib/vendor-content";
import { directoryHref, directoryPage, NO_FILTERS, readFilters } from "@/lib/vendor-directory";
import { loadDirectory } from "@/lib/vendor-directory-data";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const { q, type, metro, area, page } = readFilters(await searchParams);
  // Later pages of the full list are pages of their own to a search engine,
  // since they link to different vendors. Filtered views all point at the list.
  const own = page > 1 && !q && !type && !metro && !area;
  return pageMetadata({
    path: own ? directoryHref({ ...NO_FILTERS, page }) : "/vendors",
    title: own ? `Find Wedding Vendors, page ${page}` : "Find Wedding Vendors",
    description:
      "Browse photographers, venues, florists, DJs and more — see their work, save what you love, and reach out.",
  });
}

export const dynamic = "force-dynamic";

async function signedIn() {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getUser();
  return Boolean(data.user);
}

export default async function VendorsPage({ searchParams }: { searchParams: SearchParams }) {
  const [params, vendors, isSignedIn] = await Promise.all([searchParams, loadDirectory(), signedIn()]);
  const result = vendors ? directoryPage(vendors, readFilters(params)) : null;
  const indexable = result ? [...result.spotlight, ...result.vendors].filter((v) => hasIndexableContent(v)) : [];

  return (
    <>
      {/* The listings on this page that have content of their own: an empty shell is noindex (lib/vendor-content.ts). */}
      {indexable.length > 0 && <JsonLd data={vendorItemListSchema(indexable)} />}
      <section className="mx-auto max-w-6xl px-5 pb-16 pt-10 sm:pt-14">
        <VendorDirectoryHeader count={result?.total ?? 0} />
        <div className="mt-8">
          {!result ? (
            <div role="alert" className="rounded-3xl border border-dashed border-stone-2 bg-white p-12 text-center">
              <h2 className="text-lg font-medium text-ink">We couldn&rsquo;t load the directory just now</h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-soft/75">
                The vendors are still here. Please try again in a moment.
              </p>
              {/* A plain link: a full reload is the point. */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/vendors" className="mt-6 inline-flex rounded-full border border-stone-2 px-6 py-3 text-sm font-semibold text-ink-soft hover:border-brand">
                Try again
              </a>
            </div>
          ) : result.total === 0 ? (
            <div className="rounded-3xl border border-dashed border-stone-2 bg-white p-12 text-center">
              <h2 className="text-lg font-medium text-ink">Vendors are joining now</h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-soft/75">
                We&rsquo;re building the directory with real, bookable vendors. In the
                meantime, let the AI planner suggest what to book and when.
              </p>
              <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link href="/planner" className="inline-flex rounded-full bg-gradient-to-r from-brand-btn to-brand-btn-dark px-6 py-3 text-sm font-semibold text-white">
                  Ask the AI planner
                </Link>
                <Link href="/for-vendors" className="inline-flex rounded-full border border-stone-2 px-6 py-3 text-sm font-semibold text-ink-soft hover:border-brand">
                  Are you a vendor? List your business
                </Link>
              </div>
            </div>
          ) : (
            <VendorDirectoryList result={result} />
          )}
        </div>

        <RecommendVendor signedIn={isSignedIn} />
      </section>
    </>
  );
}
