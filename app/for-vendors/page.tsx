import Link from "next/link";
import PageHero from "@/components/page-hero";
import ProfileExample from "@/components/vendor/profile-example";
import { pageMetadata } from "@/lib/site";
import { VENDOR_SIGNUP_URL, LOGIN_URL } from "@/lib/config";
import { loadDirectory } from "@/lib/vendor-directory-data";
import { findByName } from "@/lib/vendor-search";

export const metadata = pageMetadata({
  path: "/for-vendors",
  title: "For Vendors",
  description:
    "Find your business in our Florida wedding directory and claim it free, or add a new listing.",
});

// Searches the live directory, so there is nothing to prerender.
export const dynamic = "force-dynamic";

// Keep every line here to something a vendor can actually verify after signing
// up. The audience is still small, so we say so rather than implying one that
// isn't there yet — an overstated promise is the fastest way to lose the
// vendors who make the directory worth browsing.
const BENEFITS = [
  ["Showcase your work", "Add photos, performance video and audio to the inspiration gallery couples browse for ideas."],
  ["Your own profile", "A page with your details, gallery, reviews and contact info — yours to manage anytime."],
  ["Couples share your work", "When a couple saves or shares one of your images, it links straight back to your profile."],
  ["Inquiries and stats", "On a paid plan, couples can message you directly, and you can see how often your listing is viewed and clicked."],
];

// Vendors register through real signup, landing on vendor onboarding.
const REGISTER_HREF = VENDOR_SIGNUP_URL;

/** Matches listed before asking for a fuller name. */
const MAX_MATCHES = 6;

/**
 * Finding comes before adding. Most Florida wedding businesses already have a
 * page here, made from public business data, and this page used to send all of
 * them to "Register your business", which is how one business ends up with two
 * listings.
 */
export default async function ForVendorsPage({ searchParams }: { searchParams: Promise<{ business?: string | string[] }> }) {
  const [{ business }, vendors] = await Promise.all([searchParams, loadDirectory()]);
  const query = (typeof business === "string" ? business : "").trim().slice(0, 100);
  const matches = query && vendors ? findByName(vendors, query) : [];

  return (
    <>
      <PageHero
        eyebrow="For wedding vendors"
        title="Get discovered by couples"
        subtitle="Your business may already have a page here. Find it, claim it free, and make it yours."
      />

      <section className="mx-auto max-w-5xl px-5 py-16">
        <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-2">
          <div>
            <h2 className="text-2xl font-medium text-ink">
              Why vendors love Bridal Team
            </h2>
            <div className="mt-8 space-y-6">
              {BENEFITS.map(([title, body]) => (
                <div key={title} className="flex gap-4">
                  <div className="mt-1 flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-gradient-to-br from-brand-btn to-brand-btn-dark text-white">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m20 6-11 11-5-5" />
                    </svg>
                  </div>
                  <div>
                    <h3 className="font-medium text-ink">{title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-ink-soft/80">{body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* First on a phone: it is what the page is for. */}
          <div id="find" className="order-first scroll-mt-28 rounded-3xl border border-stone-2 bg-white p-6 shadow-card sm:p-8 lg:order-none">
            <h2 className="text-xl font-medium text-ink">Find your business</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              {vendors && vendors.length > 0
                ? `We already list ${vendors.length.toLocaleString("en-US")} Florida wedding businesses. If yours is one of them, claim its page for free.`
                : "Your business may already be listed. If it is, claim its page for free."}
            </p>
            {/* A plain GET form, so it works before the page's scripts load. */}
            <form action="/for-vendors#find" role="search" className="mt-4 flex flex-col gap-2 sm:flex-row">
              <input
                type="search"
                name="business"
                required
                minLength={2}
                maxLength={100}
                defaultValue={query}
                key={query}
                aria-label="Business name"
                placeholder="Your business name"
                autoComplete="organization"
                className="min-w-0 flex-1 rounded-full border border-stone-2 px-5 py-3 text-sm text-ink outline-none focus:border-brand"
              />
              <button type="submit" className="rounded-full bg-gradient-to-r from-brand-btn to-brand-btn-dark px-6 py-3 text-sm font-semibold text-white">
                Find my business
              </button>
            </form>

            {query && !vendors && (
              <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                We couldn&rsquo;t search the directory just now. Please try again in a moment.
              </p>
            )}
            {query && vendors && matches.length === 0 && (
              <p role="status" className="mt-4 rounded-xl bg-stone-4 px-4 py-3 text-sm leading-relaxed text-ink">
                No page found for &ldquo;{query}&rdquo;. Try part of the name, or add your business below.
              </p>
            )}
            {matches.length > 0 && (
              <div className="mt-5">
                <h3 className="text-sm font-medium text-ink">Is one of these yours?</h3>
                <ul className="mt-2 space-y-2">
                  {matches.slice(0, MAX_MATCHES).map((v) => (
                    <li key={v.org_id}>
                      <Link
                        href={`/v/${v.org_id}#claim`}
                        className="flex items-center justify-between gap-3 rounded-xl border border-stone-2 px-4 py-3 hover:border-brand"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-ink">{v.business_name}</span>
                          <span className="block truncate text-xs text-ink-soft">
                            {[v.category, v.city].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                        <span className="shrink-0 text-sm font-semibold text-brand-text">This is mine</span>
                      </Link>
                    </li>
                  ))}
                </ul>
                {matches.length > MAX_MATCHES && (
                  <p className="mt-2 text-xs text-ink-soft">
                    Showing {MAX_MATCHES} of {matches.length}. Type more of the name to narrow it down.
                  </p>
                )}
              </div>
            )}

            <div className="mt-6 border-t border-stone-2 pt-6">
              <h2 className="text-base font-medium text-ink">Not listed yet?</h2>
              <p className="mt-1 text-sm leading-relaxed text-ink-soft">
                Add your business and build your page. We&rsquo;re still growing our audience of
                couples, so a free listing costs nothing to try.
              </p>
              <Link
                href={REGISTER_HREF}
                className="mt-4 inline-flex rounded-full border border-stone-2 px-6 py-3 text-sm font-semibold text-ink hover:border-brand"
              >
                Add a new business
              </Link>
            </div>
            <p className="mt-4 text-xs text-ink-soft">
              Already registered?{" "}
              <Link href={LOGIN_URL} className="font-semibold text-brand-text">
                Log in
              </Link>
              {" · "}
              <Link href="/pricing" className="font-semibold text-brand-text">
                See vendor plans
              </Link>
            </p>
          </div>
        </div>
      </section>
      <ProfileExample />
    </>
  );
}
