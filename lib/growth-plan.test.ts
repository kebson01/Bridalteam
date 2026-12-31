import { describe, expect, it } from "vitest";
import type { GrowthSignals } from "./growth-advice";
import { isLate, PLAN_STEPS, planProgress, proof, stopList } from "./growth-plan";

const done = (id: string) => ({ step_id: id, done_at: "2027-01-10T00:00:00Z", note: null });
const real: GrowthSignals = {
  days: 30,
  counting_since: "2026-11-02T22:27:56Z",
  audiences: [
    { period: "now", who: "couples", visits: 307, saw_signup: 20, signups: 0, one_page: 0.922, secs: 29 },
    { period: "now", who: "vendors", visits: 105, saw_signup: 20, signups: 13, one_page: 0.59, secs: 107 },
    { period: "before", who: "couples", visits: 309, saw_signup: 15, signups: 4, one_page: 0.88, secs: 33 },
  ],
  channels: [{ channel: "Facebook", visits: 83, signups: 1, one_page: 0.976, secs: 7 }],
  articles: { visits: 49, signups: 0, one_page: 1, secs: 5 },
};

describe("planProgress", () => {
  it("starts with both January steps", () => {
    const p = planProgress([]);
    expect(p.now.map((s) => s.id)).toEqual(["couple-interviews", "compare-budget-tools"]);
    expect(p.later).toHaveLength(3);
  });
  it("moves on only when the whole stage is finished", () => {
    expect(planProgress([done("couple-interviews")]).now.map((s) => s.id)).toEqual(["compare-budget-tools"]);
    expect(planProgress([done("couple-interviews"), done("compare-budget-tools")]).now.map((s) => s.id)).toEqual(["build-tool"]);
  });
  it("keeps a step open when it only has a note, or was reopened", () => {
    expect(planProgress([{ step_id: "couple-interviews", done_at: null, note: "3 of 10 so far" }]).now).toHaveLength(2);
  });
  it("handles everything finished", () => {
    expect(planProgress(PLAN_STEPS.map((s) => done(s.id)))).toMatchObject({ now: [], later: [] });
  });
  it("marks a step late the day after it is due", () => {
    expect(isLate(PLAN_STEPS[0], "2027-01-17")).toBe(false);
    expect(isLate(PLAN_STEPS[0], "2027-01-18")).toBe(true);
    expect(isLate(PLAN_STEPS[4], "2030-01-01")).toBe(false);
  });
});

describe("live numbers", () => {
  it("fills in what to stop and the proof", () => {
    const [fb, articles] = stopList(real);
    expect(fb.why).toBe("Facebook brought 83 visits and 1 sign-up in 30 days.");
    expect(articles.why).toBe("All 49 visits that started on an article left without opening a second page.");
    expect(proof(real)).toEqual(["307 visits outside the vendor pages, 0 sign-ups.", "105 visits to the vendor pages, 13 sign-ups."]);
  });
  it("drops a stop once the numbers no longer support it", () => {
    expect(
      stopList({ ...real, channels: [{ ...real.channels[0], signups: 9 }], articles: { ...real.articles, one_page: 0.5 } }),
    ).toEqual([]);
  });
});
