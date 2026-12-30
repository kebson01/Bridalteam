import { duration } from "@/lib/analytics-format";

/**
 * Turns the analytics numbers into plain sentences: what people like and where
 * we lose them (the advice is lib/growth-advice.ts). Fixed rules, no guessing:
 * a page needs MIN_VISITS visits before anything is said about it.
 */
export const MIN_VISITS = 10;

interface Input {
  totals: { visits: number; signup_visits: number };
  top_pages: { path: string; visits: number; avg_seconds: number | null }[];
  exit_pages: { path: string; visits: number }[];
}

export interface PlainSummary {
  liked: { page: string; text: string }[];
  lost: { page: string; text: string }[];
}

const NAMES: Record<string, string> = {
  "/": "Home page",
  "/vendors": "Who to hire",
  "/v/[id]": "Vendor pages",
  "/inspiration": "Wedding ideas gallery",
  "/real-weddings": "Real weddings",
  "/wedding-checklist": "Wedding timeline",
  "/wedding-budget-calculator": "Budget calculator",
  "/wedding-website": "Wedding website page",
  "/wedding-rsvp": "Guest list and RSVP page",
  "/wedding-seating-chart": "Seating chart page",
  "/planner": "Ask a question",
  "/for-vendors": "Page for vendors",
  "/pricing": "Prices",
  "/guides": "Guides list",
  "/blog": "Blog list",
  "/about": "About us",
  "/contact": "Contact us",
  "/auth/signup": "Sign-up page",
};

// Not pages someone chooses for interest: email links and account screens.
const NOT_CONTENT = /^\/(auth|claim|unsubscribe|i|invite|connect|terms|privacy|rsvp)(\/|$)/;

export function plainPageName(path: string): string {
  if (NAMES[path]) return NAMES[path];
  const post = path.match(/^\/(blog|guides)\/([^/]+)$/);
  if (post) {
    const words = post[2].replace(/-/g, " ");
    return `${post[1] === "blog" ? "Blog" : "Guide"}: ${words[0].toUpperCase()}${words.slice(1)}`;
  }
  return path;
}

const visitsWord = (n: number) => `${n} ${n === 1 ? "visit" : "visits"}`;
const outOf10 = (share: number) => Math.round(share * 10);

export function plainSummary(data: Input): PlainSummary {
  const content = data.top_pages.filter((p) => p.visits >= MIN_VISITS && !NOT_CONTENT.test(p.path));

  const best = content
    .filter((p) => (p.avg_seconds ?? 0) >= 20)
    .sort((a, b) => (b.avg_seconds ?? 0) - (a.avg_seconds ?? 0))
    .slice(0, 3);
  const liked = best.map((p) => ({
    page: plainPageName(p.path),
    text: `People stay about ${duration(p.avg_seconds)}. ${visitsWord(p.visits)}.`,
  }));

  const exits = new Map(data.exit_pages.map((p) => [p.path, p.visits]));
  const lost: PlainSummary["lost"] = [];
  const signup = data.top_pages.find((p) => p.path === "/auth/signup");
  // Some signups happen on other pages, so this is the fewest who gave up.
  const gaveUp = signup ? signup.visits - data.totals.signup_visits : 0;
  const signupLeaks = !!signup && signup.visits >= MIN_VISITS && gaveUp / signup.visits >= 0.3;
  if (signup && signupLeaks) {
    lost.push({
      page: "Sign-up page",
      text: `${visitsWord(signup.visits)} got here, and at least ${gaveUp} left without making an account.`,
    });
  }
  content
    .map((p) => ({ ...p, left: Math.min(exits.get(p.path) ?? 0, p.visits) }))
    .filter((p) => p.left / p.visits >= 0.6)
    .sort((a, b) => b.left - a.left)
    .slice(0, 3 - lost.length)
    .forEach((p) =>
      lost.push({
        page: plainPageName(p.path),
        text: `About ${outOf10(p.left / p.visits)} out of 10 visits that open it leave the site from there.`,
      }),
    );

  return { liked, lost };
}
