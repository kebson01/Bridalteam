import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminGuard, adminUsername } from "@/lib/admin-auth";
import { sendEmail, emailLayout, escapeHtml } from "@/lib/email";
import { SITE_URL } from "@/lib/site";
import {
  PUBLIC_BUCKET,
  STORY_MAX,
  SUBMISSION_BUCKET,
  defaultTitle,
  submissionSlug,
  validSlug,
  type SubmissionPhoto,
  type SubmissionVendor,
} from "@/lib/real-wedding-submissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Reviewing the Real Weddings couples send in from /real-weddings/share.
 *
 *   GET                                   submissions, pending first, with short-lived photo links
 *   POST { id, action: "accept", ... }    copy it into real_weddings (draft, or published)
 *   POST { id, action: "publish" }        publish the draft an earlier accept made
 *   POST { id, action: "decline", reason } decline it; the reason is shown to the couple
 *   POST { id, action: "delete" }         remove it for good: the submission, the story made
 *                                         from it (draft or published) and every photo copy
 *
 * Submitted photos sit in a private bucket. Accepting copies them into the
 * public real-weddings bucket under the story's slug; until then no URL to them
 * exists beyond the signed links this page hands out for an hour.
 */

export type AdminSubmission = {
  id: string;
  contact_email: string;
  couple_names: string;
  wedding_date: string;
  city: string;
  venue: string | null;
  title: string | null;
  story: string;
  photographer: string;
  vendors: SubmissionVendor[];
  video_url: string | null;
  photos: (SubmissionPhoto & { signed_url: string | null })[];
  status: "pending" | "accepted" | "declined";
  review_note: string | null;
  reviewed_at: string | null;
  reviewed_by: string | null;
  created_at: string;
  real_wedding: { slug: string; status: "draft" | "published" } | null;
  suggested_slug: string;
  suggested_title: string;
};

const COLUMNS =
  "id, contact_email, couple_names, wedding_date, city, venue, title, story, photographer, vendors, video_url, photos, consent_at, status, review_note, reviewed_at, reviewed_by, created_at, real_wedding_id";

type Row = Omit<AdminSubmission, "photos" | "real_wedding" | "suggested_slug" | "suggested_title"> & {
  photos: SubmissionPhoto[];
  consent_at: string;
  real_wedding_id: string | null;
};

const ID = /^[0-9a-f-]{36}$/i;

export async function GET(req: Request) {
  const guard = await adminGuard(req);
  if (guard instanceof NextResponse) return guard;
  const admin = guard;

  const [pending, reviewed] = await Promise.all([
    admin.from("real_wedding_submissions").select(COLUMNS).eq("status", "pending").order("created_at", { ascending: true }).limit(50),
    admin.from("real_wedding_submissions").select(COLUMNS).neq("status", "pending").order("created_at", { ascending: false }).limit(30),
  ]);
  if (pending.error || reviewed.error) {
    const e = pending.error ?? reviewed.error;
    console.error("real wedding submissions list failed:", e?.code, e?.message);
    return NextResponse.json({ error: "Couldn't load submissions." }, { status: 500 });
  }
  const rows = [...(pending.data ?? []), ...(reviewed.data ?? [])] as Row[];

  // One signing call for every photo on the page.
  const paths = rows.flatMap((r) => r.photos.map((p) => p.path));
  const signed = new Map<string, string>();
  if (paths.length) {
    const { data } = await admin.storage.from(SUBMISSION_BUCKET).createSignedUrls(paths, 60 * 60);
    for (const s of data ?? []) if (s.path && s.signedUrl) signed.set(s.path, s.signedUrl);
  }

  const storyIds = rows.map((r) => r.real_wedding_id).filter((x): x is string => Boolean(x));
  const stories = new Map<string, { slug: string; status: "draft" | "published" }>();
  if (storyIds.length) {
    const { data } = await admin.from("real_weddings").select("id, slug, status").in("id", storyIds);
    for (const s of data ?? []) stories.set(s.id as string, { slug: s.slug as string, status: s.status as "draft" | "published" });
  }

  const submissions: AdminSubmission[] = rows.map(({ real_wedding_id, consent_at: _consent, ...r }) => ({
    ...r,
    photos: r.photos.map((p) => ({ ...p, signed_url: signed.get(p.path) ?? null })),
    real_wedding: real_wedding_id ? stories.get(real_wedding_id) ?? null : null,
    suggested_slug: submissionSlug(r.couple_names, r.city, r.wedding_date),
    suggested_title: r.title || defaultTitle(r),
  }));

  return NextResponse.json({ submissions });
}

async function loadRow(admin: SupabaseClient, id: string): Promise<Row | null> {
  const { data } = await admin.from("real_wedding_submissions").select(COLUMNS).eq("id", id).maybeSingle();
  return (data as Row | null) ?? null;
}

async function emailCouple(to: string, subject: string, heading: string, body: string, cta?: { label: string; url: string }) {
  const res = await sendEmail({ to, subject, html: emailLayout(heading, body, cta) });
  return res.sent;
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function POST(req: Request) {
  const guard = await adminGuard(req);
  if (guard instanceof NextResponse) return guard;
  const admin = guard;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }
  const id = typeof body.id === "string" && ID.test(body.id) ? body.id : "";
  const action = body.action;
  if (!id) return NextResponse.json({ error: "Missing submission." }, { status: 400 });
  if (action !== "accept" && action !== "publish" && action !== "decline" && action !== "delete") {
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  }

  const row = await loadRow(admin, id);
  if (!row) return NextResponse.json({ error: "That submission no longer exists." }, { status: 404 });
  const reviewer = await adminUsername(admin, req);

  if (action === "delete") return deleteSubmission(admin, row, reviewer);

  if (action === "decline") {
    if (row.status !== "pending") return NextResponse.json({ error: "Already reviewed." }, { status: 409 });
    const reason = str(body.reason, 600);
    if (!reason) return NextResponse.json({ error: "Give the couple a short reason." }, { status: 400 });
    const { error } = await admin
      .from("real_wedding_submissions")
      .update({ status: "declined", review_note: reason, reviewed_at: new Date().toISOString(), reviewed_by: reviewer || null })
      .eq("id", id)
      .eq("status", "pending");
    if (error) {
      console.error("real wedding decline failed:", error.code, error.message);
      return NextResponse.json({ error: "Couldn't save that." }, { status: 500 });
    }
    const emailed = await emailCouple(
      row.contact_email,
      "About your Real Weddings story",
      "Thank you for sharing your wedding",
      `<p>Thank you for sending us your story, ${escapeHtml(row.couple_names)}. We aren't able to feature it this time.</p>` +
        `<p>${escapeHtml(reason)}</p><p>Just reply to hello@bridalteam.com if you have any questions.</p>`,
    );
    return NextResponse.json({ ok: true, action, emailed });
  }

  if (action === "publish") {
    if (row.status !== "accepted" || !row.real_wedding_id) {
      return NextResponse.json({ error: "Accept the submission first." }, { status: 409 });
    }
    const { data, error } = await admin
      .from("real_weddings")
      .update({ status: "published", published_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("id", row.real_wedding_id)
      .eq("status", "draft")
      .select("slug, title")
      .maybeSingle();
    if (error) {
      console.error("real wedding publish failed:", error.code, error.message);
      return NextResponse.json({ error: "Couldn't publish it." }, { status: 500 });
    }
    if (!data) return NextResponse.json({ error: "It's already published, or the story was removed." }, { status: 409 });
    const emailed = await announce(row, data.slug as string);
    return NextResponse.json({ ok: true, action, slug: data.slug, emailed });
  }

  // accept
  if (row.status !== "pending") return NextResponse.json({ error: "Already reviewed." }, { status: 409 });
  const slug = str(body.slug, 80).toLowerCase();
  const title = str(body.title, 120) || defaultTitle(row);
  const summary = str(body.summary, 300) || null;
  const story = typeof body.story === "string" && body.story.trim() ? body.story.trim().slice(0, STORY_MAX) : row.story;
  const publish = body.publish === true;
  if (!validSlug(slug)) {
    return NextResponse.json({ error: "The web address must be lowercase words joined by hyphens." }, { status: 400 });
  }
  const { count } = await admin.from("real_weddings").select("id", { count: "exact", head: true }).eq("slug", slug);
  if ((count ?? 0) > 0) return NextResponse.json({ error: `/real-weddings/${slug} is taken. Pick another address.` }, { status: 409 });

  // Copy each photo into the public bucket under the story's slug.
  const copied: { url: string; alt: string; width?: number; height?: number }[] = [];
  for (const [i, p] of row.photos.entries()) {
    const { data: file, error: dlErr } = await admin.storage.from(SUBMISSION_BUCKET).download(p.path);
    if (dlErr || !file) {
      console.error("real wedding photo download failed:", p.path, dlErr?.message);
      return NextResponse.json({ error: `Photo ${i + 1} couldn't be read from storage.` }, { status: 500 });
    }
    const ext = (p.path.split(".").pop() ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
    const dest = `${slug}/${String(i + 1).padStart(2, "0")}.${ext}`;
    const { error: upErr } = await admin.storage
      .from(PUBLIC_BUCKET)
      .upload(dest, file, { upsert: true, contentType: file.type || undefined, cacheControl: "31536000" });
    if (upErr) {
      console.error("real wedding photo copy failed:", dest, upErr.message);
      return NextResponse.json({ error: `Photo ${i + 1} couldn't be copied.` }, { status: 500 });
    }
    const { data: pub } = admin.storage.from(PUBLIC_BUCKET).getPublicUrl(dest);
    copied.push({ url: pub.publicUrl, alt: p.alt, ...(p.width && p.height ? { width: p.width, height: p.height } : {}) });
  }

  const now = new Date().toISOString();
  const { data: created, error: insErr } = await admin
    .from("real_weddings")
    .insert({
      slug,
      couple_names: row.couple_names,
      wedding_date: row.wedding_date,
      city: row.city,
      venue: row.venue,
      title,
      summary,
      story,
      // The first photo is the cover; the rest make the gallery.
      cover_url: copied[0]?.url ?? null,
      photos: copied.slice(1),
      vendors: row.vendors,
      photographer: row.photographer,
      video_url: row.video_url,
      consent_confirmed_at: row.consent_at,
      consent_note: `Sent in by ${row.contact_email} from /real-weddings/share, with all three permission boxes ticked (couple, photographer, people shown).`,
      status: publish ? "published" : "draft",
      published_at: publish ? now : null,
    })
    .select("id")
    .single();
  if (insErr || !created) {
    console.error("real wedding insert failed:", insErr?.code, insErr?.message);
    return NextResponse.json({ error: "Couldn't create the story." }, { status: 500 });
  }

  const { error: updErr } = await admin
    .from("real_wedding_submissions")
    .update({ status: "accepted", reviewed_at: now, reviewed_by: reviewer || null, real_wedding_id: created.id })
    .eq("id", id);
  if (updErr) console.error("real wedding submission mark-accepted failed:", updErr.code, updErr.message);

  const emailed = publish ? await announce(row, slug) : false;
  return NextResponse.json({ ok: true, action, slug, published: publish, emailed });
}

/**
 * Removes a submission and everything made from it: the story (draft or
 * published, so this is also how a couple's take-down request is handled),
 * its photos in the public bucket and the originals in the private one.
 *
 * Files go first. If storage fails, the rows are still there to show the
 * admin what's left, and pressing Delete again finishes the job.
 */
async function deleteSubmission(admin: SupabaseClient, row: Row, reviewer: string) {
  type Story = { id: string; slug: string; status: string };
  let story: Story | null = null;
  if (row.real_wedding_id) {
    const { data } = await admin.from("real_weddings").select("id, slug, status").eq("id", row.real_wedding_id).maybeSingle();
    story = (data as Story | null) ?? null;
  }

  if (story) {
    // Accepting copies the photos to <slug>/01.webp, 02.jpg, …; take the whole folder.
    const { data: files, error: listErr } = await admin.storage.from(PUBLIC_BUCKET).list(story.slug, { limit: 100 });
    if (listErr) {
      console.error("real wedding delete: list failed:", story.slug, listErr.message);
      return NextResponse.json({ error: "Couldn't reach photo storage. Nothing was deleted." }, { status: 500 });
    }
    const paths = (files ?? []).map((f) => `${story.slug}/${f.name}`);
    if (paths.length) {
      const { error } = await admin.storage.from(PUBLIC_BUCKET).remove(paths);
      if (error) {
        console.error("real wedding delete: public photos failed:", story.slug, error.message);
        return NextResponse.json({ error: "Couldn't delete the story's photos. Nothing else was deleted." }, { status: 500 });
      }
    }
  }

  const originals = row.photos.map((p) => p.path).filter(Boolean);
  if (originals.length) {
    const { error } = await admin.storage.from(SUBMISSION_BUCKET).remove(originals);
    if (error) {
      console.error("real wedding delete: originals failed:", row.id, error.message);
      return NextResponse.json({ error: "Couldn't delete the original photos. Try again." }, { status: 500 });
    }
  }

  if (story) {
    const { error } = await admin.from("real_weddings").delete().eq("id", story.id);
    if (error) {
      console.error("real wedding delete: story row failed:", story.id, error.code, error.message);
      return NextResponse.json({ error: "Photos are gone but the story couldn't be deleted. Try again." }, { status: 500 });
    }
  }

  const { error } = await admin.from("real_wedding_submissions").delete().eq("id", row.id);
  if (error) {
    console.error("real wedding delete: submission row failed:", row.id, error.code, error.message);
    return NextResponse.json({ error: "The story is gone but the submission couldn't be deleted. Try again." }, { status: 500 });
  }

  console.info(
    `real wedding deleted by ${reviewer || "admin"}: ${row.couple_names}` + (story ? ` (/real-weddings/${story.slug}, ${story.status})` : ""),
  );
  return NextResponse.json({ ok: true, action: "delete", slug: story?.slug ?? null, was_published: story?.status === "published" });
}

/** Tells the couple their story is live. */
function announce(row: Row, slug: string): Promise<boolean> {
  const url = `${SITE_URL}/real-weddings/${slug}`;
  return emailCouple(
    row.contact_email,
    "Your wedding is on Bridal Team!",
    "Your story is live",
    `<p>Congratulations again, ${escapeHtml(row.couple_names)}! Your wedding is now featured in Bridal Team's Real Weddings.</p>` +
      `<p>Share it with your family and friends. If you'd ever like a change, or want it taken down, just email hello@bridalteam.com.</p>`,
    { label: "See your story", url },
  );
}
