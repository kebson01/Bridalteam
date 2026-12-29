"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { downscaleImage, loadBitmap } from "@/lib/image";
import { submitRealWedding } from "@/app/real-weddings/share/actions";
import {
  MAX_PHOTOS,
  MAX_VENDORS,
  STORY_MAX,
  STORY_MIN,
  SUBMISSION_BUCKET,
  checkSubmission,
  type SubmissionPhoto,
} from "@/lib/real-wedding-submissions";

type Picked = {
  key: string;
  file: File;
  preview: string;
  alt: string;
  /** Set once uploaded, so a retry after a failed save doesn't upload it twice. */
  uploaded?: SubmissionPhoto;
};

type VendorRow = { role: string; name: string; url: string };

const input =
  "w-full rounded-xl border border-stone-2 bg-white px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand disabled:opacity-60";
const label = "block text-sm font-semibold text-ink";
const hint = "mt-1 text-xs text-ink-soft/65";

/**
 * The couple's side of Real Weddings. Photos are downscaled in the browser and
 * uploaded to a private bucket under the couple's own folder, then the story is
 * saved by a server action. Nothing is public until an admin accepts it.
 */
export default function ShareWeddingForm({ userId }: { userId: string }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  // One folder per submission attempt, so retries keep their photos together.
  const folder = useRef<string>("");

  const [couple, setCouple] = useState("");
  const [date, setDate] = useState("");
  const [city, setCity] = useState("");
  const [venue, setVenue] = useState("");
  const [title, setTitle] = useState("");
  const [story, setStory] = useState("");
  const [photographer, setPhotographer] = useState("");
  const [photographerUrl, setPhotographerUrl] = useState("");
  const [video, setVideo] = useState("");
  const [vendors, setVendors] = useState<VendorRow[]>([{ role: "", name: "", url: "" }]);
  const [photos, setPhotos] = useState<Picked[]>([]);
  const [consentCouple, setConsentCouple] = useState(false);
  const [consentPhotographer, setConsentPhotographer] = useState(false);
  const [consentPeople, setConsentPeople] = useState(false);

  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [done, setDone] = useState(false);

  // Free the preview URLs when the form goes away.
  const previews = useRef<string[]>([]);
  useEffect(() => () => previews.current.forEach((u) => URL.revokeObjectURL(u)), []);

  function addFiles(list: FileList | null) {
    if (!list) return;
    const next: Picked[] = [];
    const errs: string[] = [];
    for (const file of Array.from(list)) {
      if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) {
        errs.push(`${file.name} isn't a photo we can use (JPEG, PNG or WebP).`);
        continue;
      }
      if (file.size > 25 * 1024 * 1024) {
        errs.push(`${file.name} is over 25 MB.`);
        continue;
      }
      const preview = URL.createObjectURL(file);
      previews.current.push(preview);
      next.push({ key: crypto.randomUUID(), file, preview, alt: "" });
    }
    setPhotos((cur) => {
      const merged = [...cur, ...next];
      if (merged.length > MAX_PHOTOS) errs.push(`Only the first ${MAX_PHOTOS} photos were kept.`);
      return merged.slice(0, MAX_PHOTOS);
    });
    setProblems(errs);
    if (fileRef.current) fileRef.current.value = "";
  }

  const move = (i: number, d: -1 | 1) =>
    setPhotos((cur) => {
      const j = i + d;
      if (j < 0 || j >= cur.length) return cur;
      const copy = [...cur];
      [copy[i], copy[j]] = [copy[j], copy[i]];
      return copy;
    });

  function payload(photoList: SubmissionPhoto[]) {
    const vendorList = vendors
      .filter((v) => v.role.trim() || v.name.trim() || v.url.trim())
      .map((v) => ({ role: v.role, name: v.name, url: v.url }));
    if (photographerUrl.trim()) {
      vendorList.unshift({ role: "Photography", name: photographer, url: photographerUrl });
    }
    return {
      couple_names: couple,
      wedding_date: date,
      city,
      venue,
      title,
      story,
      photographer,
      vendors: vendorList,
      video_url: video,
      photos: photoList,
      consent_couple: consentCouple,
      consent_photographer: consentPhotographer,
      consent_people: consentPeople,
    };
  }

  const fallbackAlt = (i: number) => `Photo ${i + 1} from ${couple.trim() || "the couple"}'s wedding`;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setProblems([]);

    // Check everything before uploading anything, with stand-in photo paths.
    const dryRun = checkSubmission(
      payload(photos.map((p, i) => ({ path: `${userId}/check/${i}`, alt: p.alt || fallbackAlt(i) }))),
      userId,
    );
    if (dryRun.problems.length) {
      setProblems(dryRun.problems);
      return;
    }

    setBusy(true);
    try {
      if (!folder.current) folder.current = crypto.randomUUID();
      const supabase = supabaseBrowser();
      const uploaded: SubmissionPhoto[] = [];
      const updated = [...photos];

      for (let i = 0; i < updated.length; i++) {
        const p = updated[i];
        const alt = p.alt.trim() || fallbackAlt(i);
        if (p.uploaded) {
          uploaded.push({ ...p.uploaded, alt });
          continue;
        }
        setProgress(`Uploading photo ${i + 1} of ${updated.length}…`);
        // 2400px on the long edge: sharp on a big screen, a few hundred KB.
        const processed = await downscaleImage(p.file, 2400);
        const bitmap = await loadBitmap(processed.blob);
        const size = { width: bitmap.width, height: bitmap.height };
        if ("close" in bitmap && typeof bitmap.close === "function") bitmap.close();

        const path = `${userId}/${folder.current}/${crypto.randomUUID()}.${processed.ext}`;
        const { error } = await supabase.storage
          .from(SUBMISSION_BUCKET)
          .upload(path, processed.blob, { upsert: false, contentType: processed.type });
        if (error) {
          console.error("real wedding photo upload failed:", error.message);
          setProblems([`Photo ${i + 1} didn't upload. Please check your connection and try again.`]);
          setPhotos(updated);
          return;
        }
        const done: SubmissionPhoto = { path, alt, ...size };
        updated[i] = { ...p, uploaded: done };
        uploaded.push(done);
      }
      setPhotos(updated);

      setProgress("Sending your story…");
      const res = await submitRealWedding(payload(uploaded));
      if (!res.ok) {
        setProblems(res.problems);
        return;
      }
      setDone(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
      router.refresh();
    } catch (err) {
      console.error("real wedding submit failed:", err);
      setProblems(["Something went wrong reading one of your photos. Please try a different one."]);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  if (done) {
    return (
      <div className="rounded-2xl border border-brand/30 bg-brand/[0.06] p-8 text-center">
        <h2 className="text-xl font-medium text-ink">Thank you! We&apos;ve got your story.</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-ink-soft/80">
          We&apos;ll read it and email you once we&apos;ve decided whether to feature it. Nothing goes live before
          then.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-8 rounded-2xl border border-stone-2 bg-white p-6 shadow-card sm:p-8">
      <fieldset className="grid gap-5 sm:grid-cols-2" disabled={busy}>
        <legend className="mb-4 text-lg font-medium text-ink">The basics</legend>
        <div className="sm:col-span-2">
          <label htmlFor="rw-couple" className={label}>Your names</label>
          <input id="rw-couple" className={input} value={couple} onChange={(e) => setCouple(e.target.value)} placeholder="Ana & Ben" maxLength={120} required />
        </div>
        <div>
          <label htmlFor="rw-date" className={label}>Wedding date</label>
          <input id="rw-date" type="date" className={input} value={date} onChange={(e) => setDate(e.target.value)} required />
        </div>
        <div>
          <label htmlFor="rw-city" className={label}>City</label>
          <input id="rw-city" className={input} value={city} onChange={(e) => setCity(e.target.value)} placeholder="Boca Raton" maxLength={80} required />
        </div>
        <div>
          <label htmlFor="rw-venue" className={label}>Venue <span className="font-normal text-ink-soft/70">(optional)</span></label>
          <input id="rw-venue" className={input} value={venue} onChange={(e) => setVenue(e.target.value)} maxLength={120} />
        </div>
        <div>
          <label htmlFor="rw-title" className={label}>A title <span className="font-normal text-ink-soft/70">(optional)</span></label>
          <input id="rw-title" className={input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Sneakers and sunset at the lake" maxLength={120} />
        </div>
      </fieldset>

      <fieldset disabled={busy}>
        <legend className="mb-2 text-lg font-medium text-ink">Your story</legend>
        <p className={hint}>
          How you met, how you planned it, what the day felt like and the moments you&apos;ll never forget. Leave a
          blank line between paragraphs.
        </p>
        <textarea
          aria-label="Your story"
          className={`${input} mt-3 min-h-56`}
          value={story}
          onChange={(e) => setStory(e.target.value)}
          maxLength={STORY_MAX}
          required
        />
        <p className={`${hint} text-right`}>
          {story.trim().length < STORY_MIN
            ? `${STORY_MIN - story.trim().length} more characters to go`
            : `${story.length} / ${STORY_MAX}`}
        </p>
      </fieldset>

      <fieldset disabled={busy}>
        <legend className="mb-2 text-lg font-medium text-ink">Photos</legend>
        <p className={hint}>
          Up to {MAX_PHOTOS}. The first one is the cover. A few words about each one help people using screen readers.
        </p>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
          multiple
          className="mt-3 block text-sm text-ink-soft file:mr-4 file:cursor-pointer file:rounded-full file:border file:border-brand/40 file:bg-white file:px-5 file:py-2 file:text-sm file:font-semibold file:text-brand-text hover:file:bg-brand/[0.06]"
          onChange={(e) => addFiles(e.target.files)}
          aria-label="Choose photos"
          disabled={busy || photos.length >= MAX_PHOTOS}
        />
        {photos.length > 0 && (
          <ul className="mt-4 grid gap-4 sm:grid-cols-2">
            {photos.map((p, i) => (
              <li key={p.key} className="rounded-xl border border-stone-2 p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.preview} alt="" className="aspect-[4/3] w-full rounded-lg object-cover" />
                <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-brand-text">{i === 0 ? "Cover photo" : `Photo ${i + 1}`}</span>
                  <span className="flex gap-1">
                    <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="rounded px-2 py-1 hover:bg-stone-4 disabled:opacity-30" aria-label={`Move photo ${i + 1} earlier`}>←</button>
                    <button type="button" onClick={() => move(i, 1)} disabled={i === photos.length - 1} className="rounded px-2 py-1 hover:bg-stone-4 disabled:opacity-30" aria-label={`Move photo ${i + 1} later`}>→</button>
                    <button type="button" onClick={() => setPhotos((cur) => cur.filter((x) => x.key !== p.key))} className="rounded px-2 py-1 text-red-700 hover:bg-red-50" aria-label={`Remove photo ${i + 1}`}>Remove</button>
                  </span>
                </div>
                <input
                  className={`${input} mt-2`}
                  value={p.alt}
                  onChange={(e) => setPhotos((cur) => cur.map((x) => (x.key === p.key ? { ...x, alt: e.target.value } : x)))}
                  placeholder="What's in this photo?"
                  aria-label={`Description of photo ${i + 1}`}
                  maxLength={200}
                />
              </li>
            ))}
          </ul>
        )}
      </fieldset>

      <fieldset className="grid gap-5 sm:grid-cols-2" disabled={busy}>
        <legend className="mb-4 text-lg font-medium text-ink">Credits</legend>
        <div>
          <label htmlFor="rw-photographer" className={label}>Photographer</label>
          <input id="rw-photographer" className={input} value={photographer} onChange={(e) => setPhotographer(e.target.value)} placeholder="Who took the photos" maxLength={120} required />
        </div>
        <div>
          <label htmlFor="rw-photographer-url" className={label}>Their website <span className="font-normal text-ink-soft/70">(optional)</span></label>
          <input id="rw-photographer-url" type="url" className={input} value={photographerUrl} onChange={(e) => setPhotographerUrl(e.target.value)} placeholder="https://" maxLength={300} />
        </div>
        <div className="sm:col-span-2">
          <p className={label}>Other vendors <span className="font-normal text-ink-soft/70">(optional)</span></p>
          <p className={hint}>Your venue, florist, DJ, cake… they&apos;ll be credited on your story.</p>
          <div className="mt-3 space-y-2">
            {vendors.map((v, i) => (
              <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1.3fr_1.3fr_auto]">
                <input className={input} value={v.role} onChange={(e) => setVendors((cur) => cur.map((x, j) => (j === i ? { ...x, role: e.target.value } : x)))} placeholder="Florist" aria-label={`Vendor ${i + 1}: what they did`} maxLength={60} />
                <input className={input} value={v.name} onChange={(e) => setVendors((cur) => cur.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="Business name" aria-label={`Vendor ${i + 1}: name`} maxLength={120} />
                <input className={input} type="url" value={v.url} onChange={(e) => setVendors((cur) => cur.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} placeholder="Website (optional)" aria-label={`Vendor ${i + 1}: website`} maxLength={300} />
                <button type="button" onClick={() => setVendors((cur) => (cur.length === 1 ? [{ role: "", name: "", url: "" }] : cur.filter((_, j) => j !== i)))} className="rounded-xl px-3 text-sm text-ink-soft hover:bg-stone-4" aria-label={`Remove vendor ${i + 1}`}>×</button>
              </div>
            ))}
          </div>
          {vendors.length < MAX_VENDORS - 1 && (
            <button type="button" onClick={() => setVendors((cur) => [...cur, { role: "", name: "", url: "" }])} className="mt-2 text-sm font-semibold text-brand-text">
              + Add a vendor
            </button>
          )}
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="rw-video" className={label}>Wedding video <span className="font-normal text-ink-soft/70">(optional)</span></label>
          <input id="rw-video" type="url" className={input} value={video} onChange={(e) => setVideo(e.target.value)} placeholder="YouTube or Vimeo link" maxLength={300} />
        </div>
      </fieldset>

      <fieldset disabled={busy}>
        <legend className="mb-2 text-lg font-medium text-ink">Permission</legend>
        <p className={hint}>Tick all three so we can feature your story.</p>
        <div className="mt-3 space-y-2">
          {(
            [
              {
                checked: consentCouple,
                set: setConsentCouple,
                title: "We both agree to share our story",
                detail: "Bridal Team may publish it and these photos on bridalteam.com and its social media.",
              },
              {
                checked: consentPhotographer,
                set: setConsentPhotographer,
                title: "Our photographer said yes",
                detail: "They're happy for these photos to be shared, credited to them.",
              },
              {
                checked: consentPeople,
                set: setConsentPeople,
                title: "Everyone pictured is OK with it",
                detail: "Anyone clearly shown in the photos is happy to appear on the site.",
              },
            ] as const
          ).map((c) => (
            <label
              key={c.title}
              className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 transition-colors ${
                c.checked ? "border-brand/50 bg-brand/[0.06]" : "border-stone-2 hover:border-brand/40"
              }`}
            >
              <input
                type="checkbox"
                checked={c.checked}
                onChange={(e) => c.set(e.target.checked)}
                className="mt-0.5 h-4 w-4 flex-none accent-[var(--color-brand)]"
              />
              <span className="text-sm">
                <span className="block font-semibold text-ink">{c.title}</span>
                <span className="block text-ink-soft/75">{c.detail}</span>
              </span>
            </label>
          ))}
        </div>
        <p className={`${hint} mt-3`}>
          We may lightly edit your story for length and spelling, and you can ask us to take it down at any time.
        </p>
      </fieldset>

      {problems.length > 0 && (
        <ul role="alert" className="space-y-1 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-4">
        <button
          type="submit"
          disabled={busy}
          className="inline-flex rounded-full bg-gradient-to-r from-brand-btn to-brand-btn-dark px-7 py-3 text-sm font-semibold text-white transition-transform hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-70"
        >
          {busy ? "Sending…" : "Send our story"}
        </button>
        {progress && <span className="text-sm text-ink-soft/75" aria-live="polite">{progress}</span>}
      </div>
    </form>
  );
}
