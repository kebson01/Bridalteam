import type { Metadata } from "next";
import Link from "next/link";
import PageHero from "@/components/page-hero";
import ClaimButton from "@/components/claim-button";
import ResendClaimLink from "@/components/resend-claim-link";
import { getClaimOffer } from "@/lib/claim-link";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * The page an outreach "claim your listing" link opens.
 *
 * Never indexed. The URL *is* the credential, and a claim link in a search
 * result is a claim link anyone can use — robots.ts disallows /claim as well,
 * because a meta tag only helps for a page a crawler has already fetched.
 */
export const metadata: Metadata = {
  title: "Claim your listing",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

type Preview = {
  org_id: string;
  business_name: string;
  category: string | null;
  city: string | null;
  region: string | null;
  website: string | null;
  description: string | null;
  claimed: boolean;
  expired: boolean;
};

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <PageHero eyebrow="For vendors" title={title} />
      <section className="mx-auto max-w-md px-5 py-16">{children}</section>
    </>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-stone-2 bg-white p-8 text-center shadow-card">
      <p className="text-sm leading-relaxed text-ink-soft/80">{children}</p>
      <Link
        href="/for-vendors"
        className="mt-6 inline-block rounded-full border border-stone-2 px-6 py-2.5 text-sm font-medium text-ink hover:border-brand hover:text-brand-text"
      >
        About listing with us
      </Link>
    </div>
  );
}

export default async function ClaimPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const supabase = await supabaseServer();

  const { data, error } = await supabase.rpc("get_claim_preview", { p_token: token });
  const preview = (Array.isArray(data) ? data[0] : data) as Preview | undefined;

  if (error) console.error("claim preview failed:", error.code, error.message);

  // One message for "no such token" and for a malformed one. There is nothing
  // useful to tell someone holding a link that was never real, and being
  // specific would only help someone probing for valid ones.
  if (!preview) {
    return (
      <Shell title="This link isn't valid">
        <Note>
          We couldn&rsquo;t find a listing for this link. It may have been mistyped, replaced
          by a newer link we emailed, or the listing may have been removed. If someone from Bridal Team emailed you,
          reply to that message and we&rsquo;ll sort it out.
        </Note>
      </Shell>
    );
  }

  if (preview.claimed) {
    return (
      <Shell title="Already claimed">
        <Note>
          <strong className="text-ink">{preview.business_name}</strong> has already been
          claimed. If that was you, sign in to manage it. If it wasn&rsquo;t, email us and
          we&rsquo;ll get it back to you.
        </Note>
      </Shell>
    );
  }

  if (preview.expired) {
    const offer = await getClaimOffer(supabaseAdmin(), preview.org_id);
    return (
      <Shell title="This link has expired">
        <div className="rounded-2xl border border-stone-2 bg-white p-8 text-center shadow-card">
          <p className="text-sm leading-relaxed text-ink-soft/80">
            The claim link for <strong className="text-ink">{preview.business_name}</strong> has
            expired, but the page is still yours to claim.
          </p>
          {offer?.maskedEmail ? (
            <ResendClaimLink token={token} maskedEmail={offer.maskedEmail} />
          ) : (
            <Link
              href={`/v/${preview.org_id}`}
              className="mt-6 inline-block rounded-full bg-gradient-to-r from-brand-btn to-brand-btn-dark px-6 py-3 text-sm font-semibold text-white"
            >
              Go to the page and press &ldquo;Claim it&rdquo;
            </Link>
          )}
        </div>
      </Shell>
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  // Most campaign listings are already published, and their email says
  // "here's your page as couples see it". Telling those vendors "it isn't
  // live" contradicts the email. Same read the public page uses: a published
  // row is visible to anyone, a draft to no one.
  const { data: liveRow } = await supabase
    .from("vendor_profiles")
    .select("org_id")
    .eq("org_id", preview.org_id)
    .eq("status", "published")
    .maybeSingle();
  const live = Boolean(liveRow);
  const location = [preview.city, preview.region].filter(Boolean).join(", ");
  const next = encodeURIComponent(`/claim/${token}`);

  return (
    <Shell title="Claim your listing">
      <div className="space-y-6">
        <div className="rounded-2xl border border-stone-2 bg-white p-8 shadow-card">
          <p className="text-xs uppercase tracking-wide text-ink-soft/70">
            {live ? "Your page on Bridal Team" : "We prepared this for you"}
          </p>
          <h2 className="mt-2 text-xl font-medium text-ink">{preview.business_name}</h2>
          <dl className="mt-4 space-y-2 text-sm">
            {preview.category && (
              <div className="flex gap-2">
                <dt className="text-ink-soft/70">Category</dt>
                <dd className="text-ink">{preview.category}</dd>
              </div>
            )}
            {location && (
              <div className="flex gap-2">
                <dt className="text-ink-soft/70">Location</dt>
                <dd className="text-ink">{location}</dd>
              </div>
            )}
            {preview.website && (
              <div className="flex gap-2">
                <dt className="text-ink-soft/70">Website</dt>
                <dd className="text-ink">{preview.website}</dd>
              </div>
            )}
          </dl>
          {preview.description && (
            <p className="mt-4 text-sm leading-relaxed text-ink-soft/85">
              {preview.description}
            </p>
          )}
          <p className="mt-5 rounded-lg bg-stone-4 px-4 py-3 text-xs leading-relaxed text-ink-soft/75">
            {live ? (
              <>
                This page is live in our directory, built from your public details. We may
                well have got some wrong: claim it to correct them, add photos, or{" "}
                <Link href={`/v/${preview.org_id}`} className="text-brand-text hover:underline">
                  see it as couples do
                </Link>
                . If you&rsquo;d rather not be listed, use the link at the bottom of our email.
              </>
            ) : (
              <>
                It isn&rsquo;t live. Nothing here is visible to anyone until you claim it and
                choose to publish — and we may well have got details wrong, which is rather
                the point of handing it to you.
              </>
            )}
          </p>
        </div>

        {user ? (
          <ClaimButton token={token} />
        ) : (
          <div className="rounded-2xl border border-stone-2 bg-white p-8 text-center shadow-card">
            <p className="text-sm leading-relaxed text-ink-soft/80">
              Create a free account to take ownership of this page. It takes about a
              minute, and there&rsquo;s no card involved.
            </p>
            <Link
              href={`/auth/signup?next=${next}`}
              className="mt-5 inline-block w-full rounded-full bg-gradient-to-r from-brand-btn to-brand-btn-dark px-6 py-3 text-sm font-semibold text-white transition-transform hover:-translate-y-0.5"
            >
              Create an account and claim it
            </Link>
            <p className="mt-4 text-xs text-ink-soft/70">
              Already have one?{" "}
              <Link href={`/auth/login?next=${next}`} className="text-brand-text hover:underline">
                Sign in
              </Link>
            </p>
          </div>
        )}
      </div>
    </Shell>
  );
}
