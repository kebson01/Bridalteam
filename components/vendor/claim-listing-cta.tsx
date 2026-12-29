"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { track } from "@/lib/events";
import {
  requestClaimByWorkEmail,
  requestListingClaimLink,
  type ListingClaimState,
  type WorkEmailClaimState,
} from "@/app/v/[id]/claim-actions";

const VENDORS_EMAIL = "vendors@bridalteam.com";
/** What we promise a vendor whose claim a person has to check (/admin/claims). */
const CLAIM_REVIEW_TIME = "2 business days";

/**
 * "Is this your business? Claim it" on an unclaimed listing page.
 *
 * Vendors find their public page far more often than they find the claim link
 * in our email, and before this the page offered no way to claim it at all.
 * Pressing the button emails a claim link to the address already on the
 * listing. With no address on file, or one they no longer use, they give a
 * work email instead: one at the listing's own website gets a link right away,
 * anything else is checked by us first (lib/claim-request.ts).
 */
export default function ClaimListingCta({
  orgId,
  businessName,
  maskedEmail,
}: {
  orgId: string;
  businessName: string;
  maskedEmail: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [otherEmail, setOtherEmail] = useState(false);
  const [state, action, pending] = useActionState<ListingClaimState, FormData>(
    requestListingClaimLink.bind(null, orgId),
    { error: null, sentTo: null },
  );

  const mailto = `mailto:${VENDORS_EMAIL}?subject=${encodeURIComponent(`Claim ${businessName} on Bridal Team`)}`;

  return (
    <section
      // /for-vendors links here, so a vendor who finds their page lands on the claim box.
      id="claim"
      aria-labelledby="claim-listing-heading"
      className="mt-6 scroll-mt-28 rounded-3xl border border-brand/30 bg-brand-wash/60 px-5 py-4 sm:px-6"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="claim-listing-heading" className="text-base font-semibold text-ink">
            Is this your business?
          </h2>
          <p className="mt-0.5 text-sm text-ink-soft">
            Claim it free, then add your photos, story and prices, so couples see your work here.{" "}
            <Link href="/for-vendors#example" className="font-medium text-brand-text underline underline-offset-2">
              See an example
            </Link>
          </p>
        </div>
        {!open && !state.sentTo && (
          <button
            type="button"
            onClick={() => {
              setOpen(true);
              track("claim_open", `/v/${orgId}`);
            }}
            className="inline-flex flex-none items-center justify-center rounded-full bg-gradient-to-r from-brand-btn to-brand-btn-dark px-5 py-2.5 text-sm font-semibold text-white"
          >
            Claim it
          </button>
        )}
      </div>

      {state.sentTo ? (
        <p role="status" className="mt-3 rounded-xl bg-white px-4 py-3 text-sm text-ink">
          We&rsquo;ve sent a claim link to <strong>{state.sentTo}</strong>. Open it from that inbox to
          finish. It can take a few minutes to arrive, so please check your spam folder too.
        </p>
      ) : (
        open &&
        (maskedEmail && !otherEmail ? (
          <form action={action} className="mt-3 rounded-xl bg-white px-4 py-4">
            <p className="text-sm text-ink-soft">
              To confirm it&rsquo;s you, we&rsquo;ll email a claim link to <strong className="text-ink">{maskedEmail}</strong>,
              the address we have on file for this listing.
            </p>
            {/* Honeypot: hidden from people, filled in by bots. */}
            <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
            {state.error && (
              <p role="alert" className="mt-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                {state.error}
              </p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <button
                type="submit"
                disabled={pending}
                className="inline-flex items-center justify-center rounded-full bg-gradient-to-r from-brand-btn to-brand-btn-dark px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-70"
              >
                {pending ? "Sending…" : "Email me the claim link"}
              </button>
              <button
                type="button"
                onClick={() => setOtherEmail(true)}
                className="text-sm font-medium text-brand-text hover:underline"
              >
                No longer use that address?
              </button>
            </div>
          </form>
        ) : (
          <WorkEmailForm orgId={orgId} mailto={mailto} />
        ))
      )}
    </section>
  );
}

const INPUT = "mt-1 w-full rounded-xl border border-stone-2 bg-white px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand disabled:opacity-60";

function WorkEmailForm({ orgId, mailto }: { orgId: string; mailto: string }) {
  const [state, action, pending] = useActionState<WorkEmailClaimState, FormData>(requestClaimByWorkEmail.bind(null, orgId), {
    error: null,
    outcome: null,
  });
  // Controlled, because React clears a form's fields once its action finishes,
  // and a vendor who mistyped one shouldn't have to fill in all three again.
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");

  if (state.outcome) {
    return (
      <p role="status" className="mt-3 rounded-xl bg-white px-4 py-3 text-sm text-ink">
        {state.outcome === "sent" ? (
          <>
            We&rsquo;ve sent a claim link to <strong>{email}</strong>. Open it from that inbox to finish. It can take a
            few minutes to arrive, so please check your spam folder too.
          </>
        ) : (
          <>Thank you. We&rsquo;ll check your request and reply to <strong>{email}</strong> within {CLAIM_REVIEW_TIME}, with your claim link once it&rsquo;s approved.</>
        )}
      </p>
    );
  }

  return (
    <form action={action} className="mt-3 space-y-3 rounded-xl bg-white px-4 py-4">
      <p className="text-sm text-ink-soft">
        Use an email address at your business&rsquo;s own website and we&rsquo;ll usually send your claim link right away.
        With any other address, such as Gmail, a person checks your request first and replies within{" "}
        {CLAIM_REVIEW_TIME}.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-medium text-ink-soft">
          Your name
          <input name="name" required minLength={2} maxLength={120} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} disabled={pending} className={INPUT} />
        </label>
        <label className="block text-sm font-medium text-ink-soft">
          Work email
          <input name="email" type="email" required maxLength={254} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={pending} className={INPUT} />
        </label>
      </div>
      <label className="block text-sm font-medium text-ink-soft">
        Anything that helps us confirm it&rsquo;s yours (optional)
        <textarea name="note" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} disabled={pending} className={INPUT} />
      </label>
      {/* Honeypot: hidden from people, filled in by bots. */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      {state.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {state.error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex items-center justify-center rounded-full bg-gradient-to-r from-brand-btn to-brand-btn-dark px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-70"
        >
          {pending ? "Sending…" : "Claim this page"}
        </button>
        <a href={mailto} className="text-sm font-medium text-brand-text hover:underline">
          Email us instead
        </a>
      </div>
    </form>
  );
}
