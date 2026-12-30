import Link from "next/link";
import PageHero from "@/components/page-hero";
import { TIERS } from "@/lib/tiers";
import { pageMetadata } from "@/lib/site";
import { SIGNUP_URL } from "@/lib/config";

export const metadata = pageMetadata({
  path: "/pricing",
  title: "Pricing",
  description: "Free for couples. Vendors grow with Pro and Featured plans.",
});

type VendorTier = {
  name: string;
  price: string;
  note: string;
  blurb: string;
  features: string[];
  cta: string;
  highlight?: boolean;
};

const VENDOR_TIERS: VendorTier[] = [
  {
    name: TIERS.free.name,
    price: "Free",
    note: "forever",
    blurb: "Get found and get reached. No charge, ever.",
    features: [
      "Listed in the vendor directory",
      "Link to your website",
      "Your phone and location on your profile",
      `Gallery up to ${TIERS.free.entitlements.galleryLimit} photos`,
    ],
    cta: "List your business",
  },
  {
    name: TIERS.pro.name,
    price: `$${TIERS.pro.priceMonthly}`,
    note: "/ month",
    blurb: "Everything you need to win more couples.",
    features: [
      "Everything in Free",
      "Unlimited gallery",
      "Post to Inspiration",
      "Receive inquiries directly",
      "View & click stats",
    ],
    cta: "Start Pro",
    highlight: true,
  },
  {
    name: TIERS.featured.name,
    price: `$${TIERS.featured.priceMonthly}`,
    note: "/ month",
    blurb: "Rise to the top of your category.",
    features: [
      "Everything in Pro",
      "Top-of-category placement in your area",
      "Homepage & Inspiration boosts",
      "“Featured” badge on your listing",
      "Priority placement in search and browse",
    ],
    cta: "Go Featured",
  },
];

export default function PricingPage() {
  return (
    <>
      <PageHero
        eyebrow="Simple pricing"
        title="Free for couples"
        subtitle="Couples can use every planning tool for free, and we don't ask for a card. Vendors can list for free or pick a paid plan."
      />

      {/* Couples */}
      <section className="mx-auto max-w-3xl px-5 pt-14">
        <div className="rounded-3xl border border-brand bg-ink p-8 text-white shadow-card">
          <span className="mb-3 inline-flex w-fit rounded-full bg-brand-btn px-3 py-1 text-xs font-semibold uppercase tracking-wider text-white">
            Free forever
          </span>
          <h2 className="text-lg font-medium text-brand-amber">Couples</h2>
          <div className="mt-3 flex items-end gap-1">
            <span className="text-4xl font-semibold">Free</span>
            <span className="mb-1 text-sm text-white/60">forever</span>
          </div>
          <p className="mt-2 text-sm text-white/70">
            The checklist, budget, guest list, seating chart, wedding website and answers to your questions.
          </p>
          <Link
            href={SIGNUP_URL}
            className="mt-6 inline-flex rounded-full bg-white px-6 py-3 text-sm font-semibold text-brand-text"
          >
            Start free
          </Link>
        </div>
      </section>

      {/* Vendors */}
      <section className="mx-auto max-w-5xl px-5 py-14">
        <div className="mb-8 text-center">
          <h2 className="text-2xl font-medium text-ink">For vendors</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-ink-soft/75">
            Start free, upgrade when you&rsquo;re ready to grow. Cancel anytime.
          </p>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {VENDOR_TIERS.map((t) => (
            <div
              key={t.name}
              className={`flex flex-col rounded-3xl border p-8 shadow-card ${
                t.highlight ? "border-brand ring-1 ring-brand" : "border-stone-2 bg-white"
              }`}
            >
              {t.highlight && (
                <span className="mb-3 inline-flex w-fit rounded-full bg-brand-btn px-3 py-1 text-xs font-semibold uppercase tracking-wider text-white">
                  Most popular
                </span>
              )}
              <h3 className="text-lg font-medium text-brand-text">{t.name}</h3>
              <div className="mt-3 flex items-end gap-1">
                <span className="text-4xl font-semibold text-ink">{t.price}</span>
                <span className="mb-1 text-sm text-ink-soft/70">{t.note}</span>
              </div>
              <p className="mt-2 text-sm text-ink-soft/75">{t.blurb}</p>
              <ul className="mt-6 flex-1 space-y-3">
                {t.features.map((f) => (
                  <li key={f} className="flex items-start gap-2.5 text-sm">
                    <span className="mt-0.5 text-brand-text">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m20 6-11 11-5-5" />
                      </svg>
                    </span>
                    <span className="text-ink-soft/85">{f}</span>
                  </li>
                ))}
              </ul>
              <Link
                href="/for-vendors"
                className="mt-8 rounded-full bg-gradient-to-r from-brand-btn to-brand-btn-dark px-6 py-3 text-center text-sm font-semibold text-white transition-transform hover:-translate-y-0.5"
              >
                {t.cta}
              </Link>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
