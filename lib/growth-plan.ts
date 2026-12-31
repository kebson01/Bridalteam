import type { SupabaseClient } from "@supabase/supabase-js";
import type { GrowthSignals } from "@/lib/growth-advice";

/**
 * The plan shown at the top of /admin/analytics: one goal, who does what next
 * and why, what to stop, and the numbers behind it. The wording is fixed here;
 * which steps are finished lives in public.plan_steps.
 */
export const GOAL = { target: 50, by: "April 4th" };

/**
 * The "What can we afford?" tool does not exist yet, so nobody can have used
 * it: these are true zeros. Counting has to be connected when it is built.
 */
export const TOOL_LIVE = false;
export const SCORECARD = [
  { label: "Couples who saved a plan", now: 0, target: GOAL.target },
  { label: "Visits to the tool", now: 0, target: 500 },
  { label: "Visits that finished it", now: 0, target: 200 },
  { label: "Couples who shared their plan", now: 0, target: 15 },
  { label: "Couples who came back in 2 weeks", now: 0, target: 20 },
];

export interface PlanStep {
  id: string;
  /** Steps in the same stage happen together. The next stage starts when they are all finished. */
  stage: number;
  /** Left out when `what` already names who does it. */
  who?: string;
  what: string;
  when: string;
  /** Last day, YYYY-MM-DD. */
  due: string | null;
  why: string;
  soWhat: string;
}

export const PLAN_STEPS: PlanStep[] = [
  {
    id: "couple-interviews",
    stage: 1,
    who: "Tee",
    what: "Interview 10 couples.",
    when: "By January 17th",
    due: "2027-01-17",
    why: "We’re guessing that money is their biggest worry.",
    soWhat: "If 6 of 10 agree, we build the tool. If they don’t, we choose a different one.",
  },
  {
    id: "compare-budget-tools",
    stage: 1,
    who: "Claude",
    what: "Compare the budget tools on The Knot, Zola and WeddingWire.",
    when: "By January 17th",
    due: "2027-01-17",
    why: "Couples can already use those tools for free.",
    soWhat: "We learn what ours has to do better.",
  },
  {
    id: "build-tool",
    stage: 2,
    what: "Claude builds the tool, and Kebson reviews it.",
    when: "January 18th to February 7th",
    due: "2027-02-07",
    why: "Couples don’t have a reason to sign up yet.",
    soWhat: "Couples have something worth saving.",
  },
  {
    id: "posts-to-tool",
    stage: 3,
    what: "Claude drafts posts that lead to the tool, and Tee approves them.",
    when: "February 8th to April 4th",
    due: "2027-04-04",
    why: "The tool can’t help couples who never see it.",
    soWhat: "We need about 60 visits a week to reach 50 saved plans.",
  },
  {
    id: "invite-vendors",
    stage: 4,
    what: "Kebson and Tee invite 30 vendors to show their prices.",
    when: "After 25 saved plans",
    due: null,
    why: "Vendors need to see that couples are here.",
    soWhat: "Couples see real local prices.",
  },
];

export interface StepRecord {
  step_id: string;
  done_at: string | null;
  note: string | null;
}

/** Null when it couldn't be read, so the page can say so instead of showing finished work as unfinished. */
export async function planSteps(admin: SupabaseClient): Promise<StepRecord[] | null> {
  const { data, error } = await admin.from("plan_steps").select("step_id, done_at, note");
  if (error) {
    console.error("plan_steps read failed:", error.code, error.message);
    return null;
  }
  return data as StepRecord[];
}

/** Splits the plan into finished, now (the first stage with anything left) and later. */
export function planProgress(records: StepRecord[]) {
  const done = new Set(records.filter((r) => r.done_at).map((r) => r.step_id));
  const open = PLAN_STEPS.filter((s) => !done.has(s.id));
  const stage = open[0]?.stage;
  return {
    finished: PLAN_STEPS.filter((s) => done.has(s.id)),
    now: open.filter((s) => s.stage === stage),
    later: open.filter((s) => s.stage !== stage),
  };
}

/** `today` is YYYY-MM-DD, so plain comparison works. */
export const isLate = (step: PlanStep, today: string) => step.due !== null && today > step.due;

const n = (value: number, one: string) => `${value.toLocaleString("en-US")} ${one}${value === 1 ? "" : "s"}`;

/** What to stop, each shown only while the live numbers still support it. */
export function stopList(s: GrowthSignals) {
  const out: { action: string; why: string; instead: string }[] = [];
  const fb = s.channels.find((c) => c.channel === "Facebook");
  if (fb && fb.visits >= 30 && fb.signups / fb.visits < 0.03) {
    out.push({
      action: "Stop posting the same kind of Facebook links.",
      why: `Facebook brought ${n(fb.visits, "visit")} and ${n(fb.signups, "sign-up")} in ${s.days} days.`,
      instead: "Send every post to the tool when it’s ready.",
    });
  }
  const a = s.articles;
  if (a.visits >= 20 && a.one_page >= 0.9) {
    const left = Math.round(a.visits * a.one_page);
    out.push({
      action: "Stop writing new articles until the tool is ready.",
      why: `${left === a.visits ? `All ${a.visits}` : `${left} of ${a.visits}`} visits that started on an article left without opening a second page.`,
      instead: "End each article with a link to the tool.",
    });
  }
  return out;
}

export function proof(s: GrowthSignals): string[] {
  const get = (who: "couples" | "vendors") => s.audiences.find((a) => a.period === "now" && a.who === who) ?? { visits: 0, signups: 0 };
  const [c, v] = [get("couples"), get("vendors")];
  return [
    `${n(c.visits, "visit")} outside the vendor pages, ${n(c.signups, "sign-up")}.`,
    `${n(v.visits, "visit")} to the vendor pages, ${n(v.signups, "sign-up")}.`,
  ];
}
