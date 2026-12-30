"use server";

import { canonicalCategory } from "@/lib/categories";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { findUnclaimedListing, type ListingMatch } from "@/lib/listing-match";

export type OnboardingState = {
  error: string | null;
  /** An unclaimed listing with the same business name: offer it before creating a duplicate. */
  match?: ListingMatch | null;
};

function str(v: FormDataEntryValue | null, max = 200) {
  const s = typeof v === "string" ? v.trim() : "";
  return s ? s.slice(0, max) : null;
}

/**
 * Creates the account's organization, its first wedding, and the owner's
 * membership.
 *
 * Everything here runs as the signed-in user through RLS — no service-role
 * shortcut. The org_members insert relies on the bootstrap branch of the
 * "Admins add members, founders bootstrap" policy: you may add yourself to an
 * org that has no members yet, and only admins may add anyone after that.
 */
export async function createWorkspace(
  _prev: OnboardingState,
  formData: FormData,
): Promise<OnboardingState> {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "You need to be signed in." };

  const rawType = formData.get("account_type");

  // Guests, wedding party, family, or someone browsing. Nothing to create —
  // no org, no wedding — so all that's recorded is that they chose this, which
  // is what lets /dashboard give them a home instead of sending them back
  // here. User metadata is writable by the account holder; that's fine because
  // this only steers routing and grants nothing (access still comes from
  // org_members and wedding_members under RLS).
  if (rawType === "explorer") {
    const displayName = str(formData.get("display_name"), 100);
    const { error } = await supabase.auth.updateUser({
      data: {
        account_type: "explorer",
        ...(displayName && !user.user_metadata?.full_name ? { full_name: displayName } : {}),
      },
    });
    if (error) {
      console.error("explorer updateUser failed:", error.code, error.message);
      return { error: "We couldn't save that. Please try again." };
    }
    redirect("/dashboard");
  }

  // Vendors take a separate path: a vendor org + profile, no wedding.
  if (rawType === "vendor") {
    const businessName = str(formData.get("business_name"), 160);
    const category = canonicalCategory(str(formData.get("vendor_category"), 80));
    if (!businessName) return { error: "What's your business called?" };

    // Already listed? Show that listing instead of quietly making a second one
    // (lib/listing-match.ts). The vendor can still go ahead with a new page
    // ("not my business"), which posts skip_match.
    if (formData.get("skip_match") !== "1") {
      const admin = supabaseAdmin();
      const match = admin ? await findUnclaimedListing(admin, businessName).catch(() => null) : null;
      if (match) return { error: null, match };
    }

    const { error } = await supabase.rpc("create_vendor_account", {
      p_business_name: businessName,
      p_category: category,
    });
    if (error) {
      console.error("create_vendor_account failed:", error.code, error.message);
      return { error: "We couldn't create your vendor account. Please try again." };
    }
    redirect("/vendor");
  }

  const accountType = rawType === "planner_company" ? "planner_company" : "couple";
  const isCompany = accountType === "planner_company";

  const companyName = str(formData.get("company_name"));
  const partnerOne = str(formData.get("partner_one"), 100);
  const partnerTwo = str(formData.get("partner_two"), 100);
  const eventDate = str(formData.get("event_date"), 10);
  const city = str(formData.get("city"), 100);
  const guestsRaw = str(formData.get("guest_count"), 10);
  const budgetRaw = str(formData.get("budget"), 20);
  const style = str(formData.get("style"), 200);

  if (isCompany && !companyName) return { error: "What's your company called?" };
  if (!isCompany && !partnerOne) return { error: "Tell us at least one of your names." };

  const guestCount = guestsRaw ? Number.parseInt(guestsRaw, 10) : null;
  if (guestCount !== null && (Number.isNaN(guestCount) || guestCount < 0 || guestCount > 100000)) {
    return { error: "That guest count doesn't look right." };
  }

  const budget = budgetRaw ? Number.parseFloat(budgetRaw.replace(/[^0-9.]/g, "")) : null;
  const budgetCents =
    budget !== null && Number.isFinite(budget) && budget >= 0 ? Math.round(budget * 100) : null;

  const orgName =
    companyName ?? [partnerOne, partnerTwo].filter(Boolean).join(" & ") ?? "My wedding";

  // One RPC rather than four inserts. Creating the org from the client fails on
  // RLS: supabase-js emits `INSERT ... RETURNING`, and RETURNING requires the
  // new row to pass the SELECT policy (is_org_member), which can't be true
  // before the membership exists. The function is SECURITY DEFINER and derives
  // every row from auth.uid(), so it also makes the whole setup atomic.
  const { data, error } = await supabase.rpc("create_workspace", {
    p_type: accountType,
    p_org_name: orgName,
    p_partner_one: partnerOne,
    p_partner_two: partnerTwo,
    p_event_date: eventDate || null,
    p_city: city,
    p_guest_count: guestCount,
    p_budget_cents: budgetCents,
    p_style: style,
  });

  if (error) {
    console.error("create_workspace failed:", error.code, error.message);
    return { error: "We couldn't create your workspace. Please try again." };
  }

  const result = Array.isArray(data) ? data[0] : data;

  // Couples go to the invite step rather than straight to the workspace. One
  // wedding already contains ten to twenty people and the product is built
  // around them, but the invite form lived on a tab inside the workspace — so
  // the loop that turns a bridesmaid into a future bride only ran for couples
  // who went looking for it. Skipping is one click; see
  // app/onboarding/invite/page.tsx.
  //
  // Planner companies have no wedding yet, so there is nobody to invite; they
  // keep going to their dashboard.
  if (result?.wedding_id) redirect("/onboarding/invite?new=1");
  redirect("/dashboard");
}
