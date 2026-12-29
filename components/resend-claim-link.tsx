"use client";

import { useActionState } from "react";
import { resendClaimLink } from "@/app/claim/[token]/actions";
import type { ClaimLinkResult } from "@/lib/claim-link";

export default function ResendClaimLink({ token, maskedEmail }: { token: string; maskedEmail: string }) {
  const [state, action, pending] = useActionState<ClaimLinkResult, FormData>(resendClaimLink.bind(null, token), {
    error: null,
    sentTo: null,
  });

  if (state.sentTo) {
    return (
      <p role="status" className="mt-6 rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800">
        We&rsquo;ve sent a new link to {state.sentTo}. Please check your spam folder too.
      </p>
    );
  }
  return (
    <form action={action} className="mt-6">
      {state.error && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-full bg-gradient-to-r from-brand-btn to-brand-btn-dark px-6 py-3 text-sm font-semibold text-white disabled:opacity-70"
      >
        {pending ? "Sending…" : "Send me a new link"}
      </button>
      <p className="mt-3 text-xs leading-relaxed text-ink-soft/70">
        It goes to {maskedEmail}, the address on file for this listing.
      </p>
    </form>
  );
}
