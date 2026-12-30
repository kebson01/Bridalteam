import type { Metadata } from "next";
import { redirect } from "next/navigation";
import PageHero from "@/components/page-hero";
import { supabaseServer } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Wedding Invitation",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * Redeems an emailed wedding invite. If the visitor isn't signed in yet, we send
 * them to sign up / log in first, preserving the invite link as `next` so they
 * land right back here and are joined automatically.
 */
export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(`/auth/signup?next=/invite/${token}`);
  }

  const { data: weddingId, error } = await supabase.rpc("accept_wedding_invite", {
    p_token: token,
  });

  if (error || !weddingId) {
    // Invite links are single-use (migration 20261209150000): once someone has
    // accepted, the link works only for them. Say so, rather than calling a
    // link that was real a moment ago "invalid".
    const used = /already been used/i.test(error?.message ?? "");
    return (
      <>
        <PageHero
          eyebrow="Invitation"
          title={used ? "This invite has already been accepted" : "This invite isn't valid"}
        />
        <section className="mx-auto max-w-md px-5 py-16 text-center text-ink-soft/75">
          <p>
            {used
              ? "Each invite link can only be used by one person, and someone has already joined with this one. If that wasn't you, ask the couple to send you your own invite."
              : "This invitation link is invalid or has expired. Ask the couple to send you a fresh one."}
          </p>
        </section>
      </>
    );
  }

  const { data: me } = await supabase
    .from("wedding_members")
    .select("role")
    .eq("wedding_id", weddingId)
    .eq("user_id", user.id)
    .maybeSingle();

  // ?joined lets the page tell Google Analytics once (components/arrival-counts.tsx).
  redirect(`/w/${weddingId}?joined=${encodeURIComponent(me?.role ?? "other")}`);
}
