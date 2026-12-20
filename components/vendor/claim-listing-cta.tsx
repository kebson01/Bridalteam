"use client";

import { useActionState, useState } from "react";
import { requestListingClaimLink, type ListingClaimState } from "@/app/v/[id]/claim-actions";

const VENDORS_EMAIL = "vendors@bridalteam.com";

/**
 * "Is this your business? Claim it" on an unclaimed listing page.
 *
 * Vendors find their public page far more often than they find the claim link
 * in our email, and before this the page offered no way to claim it at all.
 * Pressing the button emails a claim link to the address already on the
 * listing. A listing with no address on file gets an email-us link instead.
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
  const [state, action, pending] = useActionState<ListingClaimState, FormData>(
    requestListingClaimLink.bind(null, orgId),
    { error: null, sentTo: null },
  );

  const mailto = `mailto:${VENDORS_EMAIL}?subject=${encodeURIComponent(`Claim ${businessName} on Bridal Team`)}`;

  return (
    <section
      aria-labelledby="claim-listing-heading"
      className="mt-6 rounded-3xl border border-brand/30 bg-brand-wash/60 px-5 py-4 sm:px-6"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="claim-listing-heading" className="text-base font-semibold text-ink">
            Is this your business?
          </h2>
          <p className="mt-0.5 text-sm text-ink-soft">
            Claim this page for free to correct your details and add a description and photos.
          </p>
        </div>
        {!open && !state.sentTo && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex flex-none items-center justify-center rounded-full bg-gradient-to-r from-brand to-brand-dark px-5 py-2.5 text-sm font-semibold text-white"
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
        (maskedEmail ? (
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
                className="inline-flex items-center justify-center rounded-full bg-gradient-to-r from-brand to-brand-dark px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-70"
              >
                {pending ? "Sending…" : "Email me the claim link"}
              </button>
              <a href={mailto} className="text-sm font-medium text-brand-text hover:underline">
                No longer use that address?
              </a>
            </div>
          </form>
        ) : (
          <p className="mt-3 rounded-xl bg-white px-4 py-3 text-sm text-ink-soft">
            Email{" "}
            <a href={mailto} className="font-medium text-brand-text hover:underline">
              {VENDORS_EMAIL}
            </a>{" "}
            from your business email address and we&rsquo;ll transfer the page to you.
          </p>
        ))
      )}
    </section>
  );
}
