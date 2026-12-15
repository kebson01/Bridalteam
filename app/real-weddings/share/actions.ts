"use server";

import { supabaseServer } from "@/lib/supabase/server";
import { overRateLimit } from "@/lib/rate-limit";
import { sendEmail, emailLayout, escapeHtml } from "@/lib/email";
import { SITE_URL } from "@/lib/site";
import { checkSubmission } from "@/lib/real-wedding-submissions";

/** Where a new submission is announced. */
const REVIEW_INBOX = process.env.REAL_WEDDINGS_INBOX?.trim() || "hello@bridalteam.com";

/** A couple sends one wedding; three a day leaves room for a retry or two. */
const SUBMISSION_LIMIT = { max: 3, windowSeconds: 24 * 60 * 60 };

export type SubmitResult = { ok: true } | { ok: false; problems: string[] };

/**
 * Saves a couple's story as a pending submission. The photos are already in
 * the private bucket (uploaded from the browser under the couple's own folder);
 * this records them. Runs as the signed-in user, so RLS decides what may be
 * written, and nothing becomes public until an admin accepts it.
 */
export async function submitRealWedding(raw: unknown): Promise<SubmitResult> {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !user.email) return { ok: false, problems: ["Please sign in again to send your story."] };

  const { input, problems } = checkSubmission(raw, user.id);
  if (problems.length) return { ok: false, problems };

  if (await overRateLimit(supabase, "real_wedding_submissions", "user_id", user.id, SUBMISSION_LIMIT)) {
    return { ok: false, problems: ["You've sent a few stories today. Please try again tomorrow, or email hello@bridalteam.com."] };
  }

  const { data, error } = await supabase
    .from("real_wedding_submissions")
    .insert({
      user_id: user.id,
      contact_email: user.email,
      couple_names: input.couple_names,
      wedding_date: input.wedding_date,
      city: input.city,
      venue: input.venue ?? null,
      title: input.title ?? null,
      story: input.story,
      photographer: input.photographer,
      vendors: input.vendors,
      video_url: input.video_url ?? null,
      photos: input.photos,
      consent_couple: input.consent_couple,
      consent_photographer: input.consent_photographer,
      consent_people: input.consent_people,
    })
    .select("id")
    .single();

  if (error || !data) {
    console.error("real wedding submission insert failed:", error?.code, error?.message);
    return { ok: false, problems: ["We couldn't save your story. Please try again in a minute."] };
  }

  // Best effort: the admin page lists every pending submission either way.
  await sendEmail({
    to: REVIEW_INBOX,
    replyTo: user.email,
    subject: `New Real Wedding to review: ${input.couple_names}`,
    html: emailLayout(
      "A couple sent in their wedding",
      `<p><b>${escapeHtml(input.couple_names)}</b>, ${escapeHtml(input.city)} (${escapeHtml(input.wedding_date)}), ` +
        `${input.photos.length} photo${input.photos.length === 1 ? "" : "s"}.</p>` +
        `<p>Nothing is public yet. Read it and accept or decline it on the admin page.</p>`,
      { label: "Review it", url: `${SITE_URL}/admin/real-weddings` },
    ),
  });

  return { ok: true };
}
