import type { SupabaseClient } from "@supabase/supabase-js";
import { plainPageName } from "@/lib/plain-summary";
import { duration } from "@/lib/analytics-format";

/**
 * Advice first, numbers as proof: what to do, what to stop, and why, worked
 * out from public.growth_signals(). Fixed rules with minimum sample sizes, so
 * the same numbers always give the same advice and thin numbers give none.
 */
interface Audience {
  period: "now" | "before";
  /** "couples" is everyone who never opened a vendor page, so it can include others. */
  who: "couples" | "vendors";
  visits: number;
  saw_signup: number;
  signups: number;
  one_page: number;
  secs: number;
}
interface Channel {
  channel: string;
  visits: number;
  signups: number;
  one_page: number;
  secs: number;
}
export interface GrowthSignals {
  days: number;
  counting_since: string | null;
  audiences: Audience[];
  channels: Channel[];
  articles: { visits: number; signups: number; one_page: number; secs: number };
}

export interface Advice {
  action: string;
  why: string;
  /** Under 100 visits behind it: worth acting on, not proof. */
  early: boolean;
}
export interface GrowthAdvice {
  story: string[];
  start: Advice[];
  stop: Advice[];
}

export async function growthSignals(admin: SupabaseClient, days: number): Promise<GrowthSignals | null> {
  const { data, error } = await admin.rpc("growth_signals", { p_days: days });
  if (error || !data) {
    console.error("growth_signals failed:", error?.code, error?.message);
    return null;
  }
  return data as GrowthSignals;
}

const visits = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "visit" : "visits"}`;
const signups = (n: number) => (n === 0 ? "no sign-ups" : n === 1 ? "1 sign-up" : `${n} sign-ups`);
const inTen = (share: number) => `${Math.round(share * 10)} out of 10`;
const STRONG = 100;

export function growthAdvice(
  s: GrowthSignals,
  pages: { path: string; visits: number; avg_seconds: number | null }[],
  now = Date.now(),
): GrowthAdvice {
  const get = (period: Audience["period"], who: Audience["who"]) => s.audiences.find((a) => a.period === period && a.who === who);
  const couples = get("now", "couples");
  const vendors = get("now", "vendors");
  // Compare with the time before only if visits were being counted all through it.
  const fair = !!s.counting_since && Date.parse(s.counting_since) <= now - (2 * s.days - 3) * 86_400_000;
  const before = fair ? { couples: get("before", "couples"), vendors: get("before", "vendors") } : {};

  const story: string[] = [];
  if (couples && vendors && couples.visits + vendors.visits >= 30) {
    const cRate = couples.signups / Math.max(couples.visits, 1);
    const vRate = vendors.signups / Math.max(vendors.visits, 1);
    if (vRate > cRate * 2) {
      story.push("Vendors are signing up. Couples are not.");
      story.push(
        `Visits to the vendor pages led to ${signups(vendors.signups)} from ${visits(vendors.visits)}. Everyone else, mostly couples, led to ${signups(couples.signups)} from ${visits(couples.visits)}.`,
      );
    } else {
      story.push(cRate > vRate * 2 ? "Couples are signing up more than vendors." : "Couples and vendors are signing up at about the same rate.");
      story.push(`Couples and other visitors: ${signups(couples.signups)} from ${visits(couples.visits)}. Vendor pages: ${signups(vendors.signups)} from ${visits(vendors.visits)}.`);
    }
    const old = (before.couples?.visits ?? 0) + (before.vendors?.visits ?? 0);
    if (old >= 30) {
      const change = (couples.visits + vendors.visits - old) / old;
      const p = Math.round(Math.abs(change) * 100);
      story.push(
        p < 10
          ? `Total visits are flat compared with the ${s.days} days before.`
          : `Total visits are ${change > 0 ? "up" : "down"} ${p}% compared with the ${s.days} days before.`,
      );
    }
  }

  const start: Advice[] = [];
  const stop: Advice[] = [];

  if (couples && couples.visits >= 30 && couples.signups / couples.visits < 0.02) {
    const was = before.couples && before.couples.visits >= 30 ? ` The ${s.days} days before had ${signups(before.couples.signups)}.` : "";
    start.push({
      action: "Give couples one clear reason to sign up, on every page they land on. Offer to save their timeline and share it with a friend.",
      why: `${couples.saw_signup} of ${visits(couples.visits)} got as far as the sign-up page, and there were ${signups(couples.signups)}.${was}`,
      early: couples.visits < STRONG,
    });
  }

  const known = s.channels.filter((c) => c.channel !== "Unknown" && c.channel !== "Other sites");
  const best = known
    .filter((c) => c.visits >= 10 && c.signups > 0 && c.one_page < 0.8)
    .sort((a, b) => b.signups / b.visits - a.signups / a.visits)[0];
  if (best) {
    start.push({
      action:
        best.channel === "Google and other search"
          ? "Write more pages that answer what couples type into Google, and end each one with a next step."
          : `Put more time into ${best.channel}.`,
      why: `${best.channel} brought ${visits(best.visits)} and ${signups(best.signups)}. Those people stayed about ${duration(best.secs)}.`,
      early: best.visits < STRONG,
    });
  }

  const liked = pages
    .filter((p) => p.visits >= 10 && (p.avg_seconds ?? 0) >= 60 && !/^\/(auth|claim|i|invite|connect|unsubscribe|for-vendors)(\/|$)/.test(p.path))
    .sort((a, b) => (b.avg_seconds ?? 0) - (a.avg_seconds ?? 0))[0];
  if (liked) {
    start.push({
      action: `Put this page in front of more people: ${plainPageName(liked.path)}. Link to it from other pages, and let people save what they like there.`,
      why: `People stay about ${duration(liked.avg_seconds)} on it, longer than on any other page for couples. ${visits(liked.visits)}.`,
      early: liked.visits < STRONG,
    });
  }

  if (vendors && vendors.saw_signup >= 10 && vendors.signups / vendors.saw_signup < 0.7) {
    start.push({
      action: "Make vendor sign-up shorter.",
      why: `${vendors.saw_signup} vendor visits reached the sign-up page and ${vendors.signups} finished.`,
      early: true,
    });
  }

  known
    .filter((c) => c.visits >= 30 && c.one_page >= 0.9 && c.secs < 15)
    .forEach((c) =>
      stop.push({
        action: `Stop posting the same kind of links on ${c.channel}. Send people to one page with something to do, like picking a date or browsing ideas.`,
        why: `${c.channel} brought ${visits(c.visits)}, but people stayed about ${duration(c.secs)} and there ${c.signups === 1 ? "was" : "were"} ${signups(c.signups)}.`,
        early: c.visits < STRONG,
      }),
    );
  if (s.articles.visits >= 20 && s.articles.one_page >= 0.9) {
    stop.push({
      action: "Stop publishing articles that end without a next step. Fix the ones we have before writing new ones.",
      why: `${s.articles.one_page >= 0.995 ? "Everyone" : `About ${inTen(s.articles.one_page)} people`} who started on an article left without opening a second page. ${visits(s.articles.visits)}, about ${duration(s.articles.secs)} each.`,
      early: s.articles.visits < STRONG,
    });
  }
  return { story, start: start.slice(0, 4), stop: stop.slice(0, 3) };
}

/** What studies of the industry say. Not our numbers: ideas to test, dated so they can be replaced. */
export const INDUSTRY_NOTES = [
  {
    idea: "Help couples with money first.",
    fact: "85% of couples said the economy affected their planning, and the average wedding cost $34,000.",
    source: "The Knot 2026 Real Weddings Study",
    url: "https://www.theknotww.com/press-releases/the-knot-worldwide-unveils-2026-real-weddings-study",
  },
  {
    idea: "Help couples keep track of who they hire.",
    fact: "Couples hire about 13 vendors for one wedding.",
    source: "The Knot 2026 Real Weddings Study",
    url: "https://www.theknotww.com/press-releases/the-knot-worldwide-unveils-2026-real-weddings-study",
  },
  {
    idea: "Promise vendors real couples, not many leads.",
    fact: "In one survey, about 8 out of 10 vendors said advertising on the big directories wasn’t worth it, and many blamed poor leads.",
    source: "Evolve Your Wedding Business",
    url: "https://evolveyourweddingbusiness.com/wedding-pro-advertising/",
  },
];
