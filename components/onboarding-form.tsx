"use client";

import { useActionState, useState } from "react";
import { createWorkspace, type OnboardingState } from "@/app/onboarding/actions";
import { sendClaimLinkToListing, type ClaimLinkState } from "@/app/onboarding/claim-actions";
import { CATEGORY_ORDER } from "@/lib/categories";
import { LAUNCH_CITY, LAUNCH_REGION } from "@/lib/site";

const INPUT =
  "mt-1.5 w-full rounded-lg border border-stone-2 px-4 py-3 text-sm text-ink outline-none focus:border-brand disabled:opacity-60";

// Only `partner_one` is actually required (see app/onboarding/actions.ts), but
// nothing on the form said so, so every field read as obligatory.
const OPTIONAL = "ml-1 text-xs font-normal text-ink-soft/70";

export type OnboardingType = "couple" | "planner_company" | "vendor" | "explorer";

export default function OnboardingForm({
  initialType = "couple",
  initialDate,
}: {
  initialType?: OnboardingType;
  /** "YYYY-MM-DD", when the visitor already picked a date on the homepage. */
  initialDate?: string;
}) {
  const [accountType, setAccountType] = useState<OnboardingType>(initialType);
  const [state, formAction, pending] = useActionState<OnboardingState, FormData>(
    createWorkspace,
    { error: null },
  );

  const [link, linkAction, linkPending] = useActionState<ClaimLinkState, FormData>(sendClaimLinkToListing, {
    error: null,
    sentTo: null,
  });
  const match = accountType === "vendor" ? state.match : null;
  // Held here rather than left to the inputs: React clears a form's fields
  // after each action, and when the action answers "we already have a page
  // for this name" the vendor's next step resubmits the same form.
  const [businessName, setBusinessName] = useState("");
  const [vendorCategory, setVendorCategory] = useState("");

  const isCompany = accountType === "planner_company";
  const isVendor = accountType === "vendor";
  // Wedding party, family, guests, or someone just looking around: no wedding
  // or business to create, so the form asks for nothing but an optional name.
  const isExplorer = accountType === "explorer";

  return (
    <form action={formAction} className="rounded-2xl border border-stone-2 bg-white p-8 shadow-card">
      <input type="hidden" name="account_type" value={accountType} />

      <fieldset className="mb-8">
        <legend className="text-sm font-medium text-ink-soft">
          What brings you here?
        </legend>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {(
            [
              ["couple", "I'm planning my wedding", "You and your wedding party"],
              ["planner_company", "I'm a wedding planner", "Manage weddings for clients"],
              ["vendor", "I'm a vendor", "List my business & showcase my work"],
              ["explorer", "I'm a guest or just exploring", "Wedding party, family, or browsing for ideas"],
            ] as const
          ).map(([value, title, sub]) => (
            <button
              key={value}
              type="button"
              onClick={() => setAccountType(value)}
              aria-pressed={accountType === value}
              className={`rounded-xl border p-4 text-left transition-colors ${
                accountType === value
                  ? "border-brand bg-brand/5"
                  : "border-stone-2 hover:border-brand/50"
              }`}
            >
              <span className="block text-sm font-semibold text-ink">{title}</span>
              <span className="mt-1 block text-xs text-ink-soft/70">{sub}</span>
            </button>
          ))}
        </div>
      </fieldset>

      {isExplorer ? (
        <>
          <label className="mb-4 block">
            <span className="text-sm font-medium text-ink-soft">
              Your name <span className={OPTIONAL}>optional</span>
            </span>
            <input name="display_name" disabled={pending} placeholder="Jordan" className={INPUT} />
          </label>
          <p className="mb-6 text-xs leading-relaxed text-ink-soft/70">
            You&rsquo;ll get the free planning tools, guides and vendor directory.
            Invited to someone&rsquo;s wedding? Open the invite link from your email
            and you&rsquo;ll join it. Planning your own later? You can set it up
            any time.
          </p>
        </>
      ) : isVendor ? (
        <div className="mb-4 grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm font-medium text-ink-soft">Business name</span>
            <input
              required
              name="business_name"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              disabled={pending}
              placeholder="Bloom & Vine Florals"
              className={INPUT}
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-ink-soft">
              Category <span className={OPTIONAL}>optional</span>
            </span>
            <input
              name="vendor_category"
              list="vendor-types"
              value={vendorCategory}
              onChange={(e) => setVendorCategory(e.target.value)}
              disabled={pending}
              placeholder="Florist, Photography, Venue…"
              className={INPUT}
            />
            <datalist id="vendor-types">
              {CATEGORY_ORDER.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>
        </div>
      ) : isCompany ? (
        <label className="mb-4 block">
          <span className="text-sm font-medium text-ink-soft">Company name</span>
          <input required name="company_name" disabled={pending} placeholder="Evergreen Events" className={INPUT} />
        </label>
      ) : (
        <>
          <div className="mb-4 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-sm font-medium text-ink-soft">Your name</span>
              <input required name="partner_one" disabled={pending} placeholder="Alex" className={INPUT} />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-ink-soft">
                Partner&rsquo;s name <span className={OPTIONAL}>optional</span>
              </span>
              <input name="partner_two" disabled={pending} placeholder="Sam" className={INPUT} />
            </label>
          </div>

          <label className="mb-6 block">
            <span className="text-sm font-medium text-ink-soft">
              Wedding date <span className={OPTIONAL}>optional</span>
            </span>
            <input type="date" name="event_date" defaultValue={initialDate} disabled={pending} className={INPUT} />
            <span className="mt-1.5 block text-xs text-ink-soft/70">
              No date yet? Leave it blank — we&rsquo;ll plan backwards from one later.
            </span>
          </label>

          {/*
            City, guests, budget and style are what make a generated plan
            specific rather than generic, so they are worth asking for — but
            none of them are required, and showing all seven fields at once made
            setup read as a form to fill in before anything happens. Collapsed
            by default, one click away, with the payoff stated so skipping is an
            informed choice rather than a guess.

            <details> keeps this working with JS disabled, and inputs inside a
            closed <details> are still submitted, so the server action is
            unchanged.
          */}
          <details className="group mb-6 rounded-xl border border-stone-2">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 text-sm [&::-webkit-details-marker]:hidden">
              <span>
                <span className="font-medium text-ink">Add a few details</span>
                <span className="mt-0.5 block text-xs text-ink-soft/70">
                  Optional — the more we know, the more specific your plan.
                </span>
              </span>
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                className="size-5 shrink-0 text-ink-soft/70 transition-transform group-open:rotate-180"
              >
                <path d="M5 8l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </summary>

            <div className="border-t border-stone-2 px-4 pb-4 pt-4">
              <div className="mb-4 grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="text-sm font-medium text-ink-soft">City</span>
                  <input
                    name="city"
                    disabled={pending}
                    placeholder={`${LAUNCH_CITY}, ${LAUNCH_REGION}`}
                    className={INPUT}
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-ink-soft">Guests (roughly)</span>
                  <input type="number" name="guest_count" min={0} disabled={pending} placeholder="150" className={INPUT} />
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="text-sm font-medium text-ink-soft">Budget</span>
                  <input name="budget" inputMode="decimal" disabled={pending} placeholder="35000" className={INPUT} />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-ink-soft">Style or vibe</span>
                  <input name="style" disabled={pending} placeholder="Rustic autumn, vineyard" className={INPUT} />
                </label>
              </div>
            </div>
          </details>
        </>
      )}

      {match && (
        <div role="status" className="mb-6 rounded-xl border border-brand/30 bg-brand-wash/60 p-5">
          <input type="hidden" name="org_id" value={match.orgId} />
          <p className="text-sm font-medium text-ink">
            We already have a page for {match.businessName}
            {[match.category, match.city].filter(Boolean).length > 0 && (
              <span className="font-normal text-ink-soft/75"> ({[match.category, match.city].filter(Boolean).join(" · ")})</span>
            )}
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-soft/80">
            Claim it instead of starting over. We&rsquo;ll email a claim link to the address on that
            listing, <span className="font-medium text-ink">{match.maskedEmail}</span>. Open it while
            signed in to this account and the page is yours.
          </p>

          {link.sentTo ? (
            <p className="mt-3 rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800">
              Sent to {link.sentTo}. Check that inbox (and spam) for the link.
            </p>
          ) : (
            <button
              type="submit"
              formAction={linkAction}
              formNoValidate
              disabled={linkPending || pending}
              className="mt-3 rounded-full bg-gradient-to-r from-brand-btn to-brand-btn-dark px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-70"
            >
              {linkPending ? "Sending…" : "Email me the claim link"}
            </button>
          )}
          {link.error && (
            <p role="alert" className="mt-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
              {link.error}
            </p>
          )}

          <p className="mt-4 text-xs text-ink-soft/70">
            Not your business, or no access to that inbox?{" "}
            <button
              type="submit"
              name="skip_match"
              value="1"
              disabled={pending}
              className="font-semibold text-brand-text underline-offset-2 hover:underline"
            >
              Create a new page instead
            </button>
          </p>
        </div>
      )}

      {state.error && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-full bg-gradient-to-r from-brand-btn to-brand-btn-dark px-6 py-3 text-sm font-semibold text-white transition-transform hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-70"
      >
        {pending
          ? "Setting things up…"
          : isExplorer
            ? "Continue"
            : isVendor
            ? match
              ? "Check the name again"
              : "Create my vendor account"
            : isCompany
              ? "Create my company workspace"
              : "Create my plan"}
      </button>
    </form>
  );
}
