/**
 * Real Weddings sent in by couples from /real-weddings/share.
 *
 * A submission is private until an admin accepts it at /admin/real-weddings,
 * which copies it into real_weddings (see lib/real-weddings.ts). The checks
 * here run in the browser (so the couple sees problems before uploading) and
 * again in the server action (so a hand-made request gets the same answer).
 * supabase/migrations/20261215220000_real_wedding_submissions.sql repeats the
 * hard limits as table constraints.
 */

export const SUBMISSION_BUCKET = "real-wedding-submissions";
export const PUBLIC_BUCKET = "real-weddings";
export const MAX_PHOTOS = 12;
export const MAX_VENDORS = 15;
export const STORY_MIN = 150;
export const STORY_MAX = 8000;

export interface SubmissionPhoto {
  /** "<user id>/<submission folder>/<file>" in the private bucket. */
  path: string;
  alt: string;
  width?: number;
  height?: number;
}

export interface SubmissionVendor {
  role: string;
  name: string;
  url?: string;
}

export interface SubmissionInput {
  couple_names: string;
  wedding_date: string;
  city: string;
  venue?: string;
  title?: string;
  story: string;
  photographer: string;
  vendors: SubmissionVendor[];
  video_url?: string;
  photos: SubmissionPhoto[];
  consent_couple: boolean;
  consent_photographer: boolean;
  consent_people: boolean;
}

export type SubmissionStatus = "pending" | "accepted" | "declined";

/**
 * A YouTube or Vimeo link in a clean form (no playlist or autoplay
 * parameters), or null if it's neither. Same rule as scripts/real-wedding.mjs.
 */
export function cleanVideoUrl(url: string): string | null {
  const yt = url.match(/^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/watch\?(?:.*&)?v=|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  if (yt) return `https://www.youtube.com/watch?v=${yt[1]}`;
  const vimeo = url.match(/^https:\/\/(?:www\.)?vimeo\.com\/(\d+)/);
  return vimeo ? `https://vimeo.com/${vimeo[1]}` : null;
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Today as YYYY-MM-DD in Florida, where these weddings happen. */
function todayInFlorida(now: Date): string {
  return now.toLocaleDateString("en-CA", { timeZone: "America/New_York" });
}

/**
 * Tidies untrusted input into a SubmissionInput and lists what's wrong with
 * it. `userId` is the signed-in couple: every photo must be in their folder.
 * An empty problems list means it's good to save.
 */
export function checkSubmission(
  raw: unknown,
  userId: string,
  now: Date = new Date(),
): { input: SubmissionInput; problems: string[] } {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const problems: string[] = [];

  const vendors: SubmissionVendor[] = (Array.isArray(r.vendors) ? r.vendors : [])
    .map((v) => {
      const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
      const url = str(o.url, 300);
      return { role: str(o.role, 60), name: str(o.name, 120), ...(url ? { url } : {}) };
    })
    .filter((v) => v.role || v.name || v.url);

  const photos: SubmissionPhoto[] = (Array.isArray(r.photos) ? r.photos : []).map((p) => {
    const o = (p && typeof p === "object" ? p : {}) as Record<string, unknown>;
    const width = Number(o.width);
    const height = Number(o.height);
    return {
      path: str(o.path, 300),
      alt: str(o.alt, 200),
      ...(Number.isInteger(width) && width > 0 && Number.isInteger(height) && height > 0 ? { width, height } : {}),
    };
  });

  const videoRaw = str(r.video_url, 300);
  const video = videoRaw ? cleanVideoUrl(videoRaw) : null;

  const input: SubmissionInput = {
    couple_names: str(r.couple_names, 120),
    wedding_date: str(r.wedding_date, 10),
    city: str(r.city, 80),
    venue: str(r.venue, 120) || undefined,
    title: str(r.title, 120) || undefined,
    // Keep paragraph breaks; drop trailing spaces and runs of 3+ newlines.
    story: typeof r.story === "string" ? r.story.replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim() : "",
    photographer: str(r.photographer, 120),
    vendors,
    video_url: video ?? undefined,
    photos,
    consent_couple: r.consent_couple === true,
    consent_photographer: r.consent_photographer === true,
    consent_people: r.consent_people === true,
  };

  if (input.couple_names.length < 3) problems.push("Tell us both of your names.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.wedding_date) || Number.isNaN(Date.parse(input.wedding_date))) {
    problems.push("Add your wedding date.");
  } else if (input.wedding_date > todayInFlorida(now)) {
    problems.push("Real Weddings are for weddings that have already happened. Come back after the big day!");
  }
  if (input.city.length < 2) problems.push("Add the city you were married in.");
  if (input.story.length < STORY_MIN) {
    problems.push(`Your story is a little short. Give us at least ${STORY_MIN} characters.`);
  }
  if (input.story.length > STORY_MAX) problems.push(`Your story is over ${STORY_MAX} characters. Please trim it a little.`);
  if (input.photographer.length < 2) problems.push("Credit your photographer.");
  if (vendors.length > MAX_VENDORS) problems.push(`List up to ${MAX_VENDORS} vendors.`);
  for (const v of vendors) {
    if (!v.role || !v.name) problems.push("Each vendor needs both what they did and their name.");
    if (v.url && !/^https?:\/\/[^\s]+\.[^\s]+$/i.test(v.url)) problems.push(`"${v.url}" doesn't look like a website address.`);
  }
  if (videoRaw && !video) problems.push("The video link must be a YouTube or Vimeo link.");
  if (photos.length === 0) problems.push("Add at least one photo.");
  if (photos.length > MAX_PHOTOS) problems.push(`Choose up to ${MAX_PHOTOS} photos.`);
  const folder = `${userId}/`;
  if (photos.some((p) => !p.path.startsWith(folder) || p.path.includes(".."))) problems.push("A photo didn't upload properly. Please try again.");
  if (!input.consent_couple || !input.consent_photographer || !input.consent_people) {
    problems.push("Please tick all three permission boxes.");
  }

  // One message per kind of problem.
  return { input, problems: [...new Set(problems)] };
}

/** Slugs used by pages under /real-weddings, so a story can't take their URL. */
const RESERVED = new Set(["share"]);

/** "ana-and-ben-miami-2024" from a couple's names, city and wedding date. */
export function submissionSlug(couple: string, city: string, weddingDate: string): string {
  const words = (s: string) =>
    s
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  const slug = [words(couple).split("-").slice(0, 6).join("-"), words(city), weddingDate.slice(0, 4)]
    .filter(Boolean)
    .join("-")
    .replace(/-+/g, "-")
    .slice(0, 80)
    .replace(/-+$/g, "");
  return RESERVED.has(slug) || !slug ? `wedding-${weddingDate.slice(0, 4) || "story"}` : slug;
}

/** True for a slug the real_weddings table will accept. */
export function validSlug(slug: string): boolean {
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) && slug.length <= 80 && !RESERVED.has(slug);
}

/** A default story title when the couple left it blank. */
export function defaultTitle(input: { couple_names: string; venue?: string | null; city: string }): string {
  return input.venue ? `${input.couple_names} at ${input.venue}` : `${input.couple_names} in ${input.city}`;
}
