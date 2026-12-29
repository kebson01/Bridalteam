import type { Metadata } from "next";
import Link from "next/link";
import PageHero from "@/components/page-hero";
import { finishSignup } from "./actions";

export const metadata: Metadata = {
  title: "Confirm your email",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const STATES: Record<string, { title: string; body: string }> = {
  already_confirmed: { title: "You're already confirmed", body: "Your email is confirmed. Log in to pick up where you left off." },
  expired: {
    title: "This link has expired",
    body: "Log in with your email and password and we'll offer to send a fresh confirmation link.",
  },
  invalid: { title: "This link didn't work", body: "Log in with your email and password and we'll offer to send a fresh confirmation link." },
  failed: { title: "Something went wrong", body: "We couldn't confirm your email just now. Please try the button in your email again, or log in to get a fresh link." },
};

/** Landing page for the "confirm your email" reminder (lib/confirm-reminder.ts). */
export default async function FinishSignupPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const one = (k: string) => (Array.isArray(raw[k]) ? raw[k]?.[0] : raw[k]) ?? "";
  const state = STATES[one("state")];
  const u = one("u");
  const n = one("n");

  if (state || !u || !n) {
    const s = state ?? STATES.invalid;
    return (
      <>
        <PageHero eyebrow="Account" title={s.title} />
        <section className="mx-auto max-w-md px-5 py-16 text-ink-soft">
          <p>{s.body}</p>
          <p className="mt-6">
            <Link href="/auth/login" className="font-semibold text-brand-text">
              Log in
            </Link>
          </p>
        </section>
      </>
    );
  }

  return (
    <>
      <PageHero eyebrow="Account" title="Confirm your email" />
      <section className="mx-auto max-w-md px-5 py-16 text-ink-soft">
        <p>One click and your Bridal Team account is ready.</p>
        <form action={finishSignup} className="mt-6">
          <input type="hidden" name="u" value={u} />
          <input type="hidden" name="n" value={n} />
          <button type="submit" className="rounded-full bg-gradient-to-r from-brand-btn to-brand-btn-dark px-6 py-3 text-sm font-semibold text-white transition-transform hover:-translate-y-0.5">
            Confirm my email
          </button>
        </form>
      </section>
    </>
  );
}
