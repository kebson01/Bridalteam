"use server";

import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { stripe, priceForPlan, billingConfigured, type PaidPlan } from "@/lib/stripe";
import { SITE_URL } from "@/lib/site";
import { planGrant, PLAN_COLUMNS, PLAN_RANK } from "@/lib/tiers";

/**
 * Resolves the signed-in user's vendor org, or null.
 *
 * Queries `organizations` filtered to type='vendor' rather than reading the
 * caller's first org_members row. RLS ("Members read their org" =
 * is_org_member(id)) already scopes this to orgs they belong to, and every
 * caller here starts or modifies a Stripe subscription — so resolving to
 * whichever membership row came back first was the wrong shape for the money
 * path. A vendor who also has a couple org could have had checkout, the billing
 * portal and cancellation all silently no-op on them.
 */
async function vendorOrg() {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: org } = await supabase
    .from("organizations")
    .select(`id, name, stripe_customer_id, stripe_subscription_id, ${PLAN_COLUMNS}`)
    .eq("type", "vendor")
    .limit(1)
    .maybeSingle();
  if (!org) return null;
  return { org, userId: user.id, email: user.email ?? undefined, supabase };
}

/** Starts a Stripe Checkout for a paid tier and redirects to it. */
async function startCheckoutFor(tier: PaidPlan) {
  if (!billingConfigured() || !stripe) redirect("/vendor?billing=unavailable");
  const priceId = priceForPlan(tier);
  if (!priceId) redirect("/vendor?billing=unavailable");
  const ctx = await vendorOrg();
  if (!ctx) redirect("/vendor");

  // Already getting this tier (or better) free from a promotion or comp:
  // paying now would charge every month for nothing until the grant ends.
  // The billing page hides the button; this stops a stale page or a replayed
  // form from doing it anyway.
  const grant = planGrant(ctx.org);
  if (grant.source !== "paid" && PLAN_RANK[grant.plan] >= PLAN_RANK[tier]) {
    redirect("/vendor?billing=already_included");
  }

  // One subscription per vendor. A second checkout while one is still live
  // (active, trialing, or past_due while Stripe retries a failed card) would
  // bill them twice; send them to manage the one they have instead.
  if (ctx.org.stripe_subscription_id) {
    const existing = await stripe.subscriptions.retrieve(ctx.org.stripe_subscription_id).catch(() => null);
    if (existing && !["canceled", "incomplete_expired"].includes(existing.status)) {
      redirect("/vendor?billing=already_subscribed");
    }
  }

  // Reuse or create the Stripe customer for this org.
  let customerId = ctx.org.stripe_customer_id ?? undefined;
  if (!customerId) {
    const customer = await stripe.customers.create({
      email: ctx.email,
      name: ctx.org.name,
      metadata: { org_id: ctx.org.id },
    });
    customerId = customer.id;
    // Persist the Stripe customer id with the service role, not the user's client.
    // This lets us revoke UPDATE(stripe_customer_id) from `authenticated` (see
    // security/2026-08-phase2-lock-stripe-customer-id.sql), closing the last way a
    // signed-in vendor could tamper with their org's billing identifiers. The write
    // is still scoped to the caller's own org id (resolved from their session above).
    const admin = supabaseAdmin();
    if (!admin) redirect("/vendor?billing=unavailable");
    const { error } = await admin
      .from("organizations")
      .update({ stripe_customer_id: customerId })
      .eq("id", ctx.org.id);
    if (error) redirect("/vendor?billing=error");
  }

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${SITE_URL}/vendor?billing=success`,
    cancel_url: `${SITE_URL}/vendor?billing=cancelled`,
    // The webhook keys off this to find the org (and the price to set the plan).
    subscription_data: { metadata: { org_id: ctx.org.id } },
    metadata: { org_id: ctx.org.id },
  });

  if (!session.url) redirect("/vendor?billing=error");
  redirect(session.url);
}

/** Form actions — one per paid tier (server actions take no useful arg here). */
export async function startProCheckout() {
  await startCheckoutFor("pro");
}
export async function startFeaturedCheckout() {
  await startCheckoutFor("featured");
}

/**
 * Upgrade an existing Pro subscription to Featured in place — swaps the price on
 * the current subscription (prorated) rather than opening a second one. The
 * webhook then syncs plan=featured.
 */
export async function upgradeToFeatured() {
  if (!stripe) redirect("/vendor?billing=unavailable");
  const featuredPrice = priceForPlan("featured");
  if (!featuredPrice) redirect("/vendor?billing=unavailable");
  const ctx = await vendorOrg();
  if (!ctx?.org.stripe_subscription_id) {
    // No existing subscription — fall back to a fresh Featured checkout.
    await startCheckoutFor("featured");
    return;
  }

  const sub = await stripe.subscriptions.retrieve(ctx.org.stripe_subscription_id);
  const itemId = sub.items.data[0]?.id;
  if (!itemId) redirect("/vendor?billing=error");

  await stripe.subscriptions.update(ctx.org.stripe_subscription_id, {
    items: [{ id: itemId, price: featuredPrice }],
    proration_behavior: "create_prorations",
  });
  redirect("/vendor?billing=success");
}

/**
 * Cancels the Featured subscription at the end of the current paid period. The
 * vendor keeps Featured until then and is not charged again. Per our refund
 * policy, the current period is non-refundable — so we cancel at period end
 * rather than immediately, letting them use what they've paid for.
 */
export async function cancelSubscription() {
  if (!billingConfigured() || !stripe) redirect("/vendor?billing=unavailable");
  const ctx = await vendorOrg();
  if (!ctx?.org.stripe_subscription_id) redirect("/vendor");

  await stripe.subscriptions.update(ctx.org.stripe_subscription_id, {
    cancel_at_period_end: true,
  });
  // Optimistic; the webhook confirms it too.
  await ctx.supabase
    .from("organizations")
    .update({ cancel_at_period_end: true })
    .eq("id", ctx.org.id);

  redirect("/vendor?billing=cancel_scheduled");
}

/** Undo a scheduled cancellation — the subscription renews normally again. */
export async function resumeSubscription() {
  if (!billingConfigured() || !stripe) redirect("/vendor?billing=unavailable");
  const ctx = await vendorOrg();
  if (!ctx?.org.stripe_subscription_id) redirect("/vendor");

  await stripe.subscriptions.update(ctx.org.stripe_subscription_id, {
    cancel_at_period_end: false,
  });
  await ctx.supabase
    .from("organizations")
    .update({ cancel_at_period_end: false })
    .eq("id", ctx.org.id);

  redirect("/vendor?billing=resumed");
}

/** Opens the Stripe billing portal so the vendor can manage/cancel. */
export async function openBillingPortal() {
  if (!billingConfigured() || !stripe) redirect("/vendor?billing=unavailable");
  const ctx = await vendorOrg();
  if (!ctx?.org.stripe_customer_id) redirect("/vendor");

  const session = await stripe.billingPortal.sessions.create({
    customer: ctx.org.stripe_customer_id,
    return_url: `${SITE_URL}/vendor`,
  });
  redirect(session.url);
}
