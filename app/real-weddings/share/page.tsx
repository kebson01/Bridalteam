import type { Metadata } from "next";
import Link from "next/link";
import PageHero from "@/components/page-hero";
import ShareWeddingForm from "@/components/real-weddings/share-form";
import { supabaseServer } from "@/lib/supabase/server";
import { pageMetadata } from "@/lib/site";
import { formatWeddingDate } from "@/lib/real-weddings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  path: "/real-weddings/share",
  title: "Share your wedding",
  description: "Married in Florida? Send us your story and photos to be featured in Bridal Team's Real Weddings.",
});

const NEXT = "/real-weddings/share";

type MySubmission = {
  id: string;
  couple_names: string;
  wedding_date: string;
  status: "pending" | "accepted" | "declined";
  review_note: string | null;
  created_at: string;
  real_wedding_id: string | null;
};

const STATUS_TEXT: Record<MySubmission["status"], string> = {
  pending: "Waiting for review",
  accepted: "Accepted",
  declined: "Not featured",
};

export default async function ShareWeddingPage() {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let mine: MySubmission[] = [];
  if (user) {
    const { data } = await supabase
      .from("real_wedding_submissions")
      .select("id, couple_names, wedding_date, status, review_note, created_at, real_wedding_id")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(10);
    mine = (data ?? []) as MySubmission[];
  }

  return (
    <>
      <PageHero
        eyebrow="Real weddings"
        title="Share your wedding"
        subtitle="Married in Florida? Tell us about your day. We read every story, and with your blessing we'll feature it, with your photographer credited."
      />

      <section className="mx-auto max-w-3xl px-5 py-14">
        <ol className="mb-10 grid gap-4 text-sm text-ink-soft/80 sm:grid-cols-3">
          <li className="rounded-2xl bg-white p-5 shadow-card">
            <b className="block text-ink">1. Tell your story</b>
            How you met, the day itself and the moments you remember.
          </li>
          <li className="rounded-2xl bg-white p-5 shadow-card">
            <b className="block text-ink">2. Add your photos</b>
            Up to 12, with your photographer&apos;s permission.
          </li>
          <li className="rounded-2xl bg-white p-5 shadow-card">
            <b className="block text-ink">3. We take a look</b>
            Nothing goes live until we&apos;ve read it. We&apos;ll email you either way.
          </li>
        </ol>

        {!user ? (
          <div className="rounded-2xl border border-stone-2 bg-white p-8 text-center shadow-card">
            <h2 className="text-xl font-medium text-ink">Sign in to send your story</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-ink-soft/75">
              An account lets us reach you about your story and lets you see when it&apos;s featured. It&apos;s free.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                href={`/auth/signup?next=${encodeURIComponent(NEXT)}`}
                className="inline-flex rounded-full bg-gradient-to-r from-brand-btn to-brand-btn-dark px-6 py-3 text-sm font-semibold text-white"
              >
                Create a free account
              </Link>
              <Link
                href={`/auth/login?next=${encodeURIComponent(NEXT)}`}
                className="inline-flex rounded-full border border-stone-2 px-6 py-3 text-sm font-semibold text-ink"
              >
                Log in
              </Link>
            </div>
          </div>
        ) : (
          <>
            {mine.length > 0 && (
              <div className="mb-10 rounded-2xl border border-stone-2 bg-white p-6 shadow-card">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-brand-text">Your stories</h2>
                <ul className="mt-3 divide-y divide-stone-2">
                  {mine.map((s) => (
                    <li key={s.id} className="py-3 text-sm">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-ink">
                          {s.couple_names} · {formatWeddingDate(s.wedding_date)}
                        </span>
                        <span className="font-semibold text-ink-soft">{STATUS_TEXT[s.status]}</span>
                      </div>
                      {s.status === "declined" && s.review_note && (
                        <p className="mt-1 text-ink-soft/75">{s.review_note}</p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <ShareWeddingForm userId={user.id} />
          </>
        )}

        <p className="mt-8 text-center text-xs text-ink-soft/70">
          Questions? Email{" "}
          <a href="mailto:hello@bridalteam.com" className="font-semibold text-brand-text">
            hello@bridalteam.com
          </a>
          . You can ask us to take a featured story down at any time.
        </p>
      </section>
    </>
  );
}
