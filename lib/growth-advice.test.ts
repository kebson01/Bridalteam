import { describe, expect, it } from "vitest";
import { growthAdvice, type GrowthSignals } from "./growth-advice";

const NOW = Date.parse("2026-12-30T19:00:00Z");
const real: GrowthSignals = {
  days: 30,
  counting_since: "2026-11-02T22:27:56Z",
  audiences: [
    { period: "now", who: "couples", visits: 309, saw_signup: 20, signups: 0, one_page: 0.926, secs: 29 },
    { period: "now", who: "vendors", visits: 108, saw_signup: 20, signups: 13, one_page: 0.602, secs: 105 },
    { period: "before", who: "couples", visits: 304, saw_signup: 15, signups: 4, one_page: 0.878, secs: 34 },
    { period: "before", who: "vendors", visits: 94, saw_signup: 19, signups: 15, one_page: 0.532, secs: 81 },
  ],
  channels: [
    { channel: "Unknown", visits: 303, signups: 9, one_page: 0.828, secs: 53 },
    { channel: "Facebook", visits: 91, signups: 1, one_page: 0.978, secs: 7 },
    { channel: "Google and other search", visits: 10, signups: 2, one_page: 0.6, secs: 266 },
  ],
  articles: { visits: 49, signups: 0, one_page: 1, secs: 5 },
};
const pages = [
  { path: "/", visits: 88, avg_seconds: 17 },
  { path: "/auth/signup", visits: 40, avg_seconds: 90 },
  { path: "/inspiration", visits: 14, avg_seconds: 100 },
];

describe("growthAdvice", () => {
  const a = growthAdvice(real, pages, NOW);

  it("tells the story before any advice", () => {
    expect(a.story[0]).toBe("Vendors are signing up. Couples are not.");
    expect(a.story[1]).toContain("no sign-ups from 309 visits");
  });

  it("says what to start, with the numbers behind it", () => {
    expect(a.start.map((x) => x.action.split(".")[0])).toEqual([
      "Give couples one clear reason to sign up, on every page they land on",
      "Write more pages that answer what couples type into Google, and end each one with a next step",
      "Put this page in front of more people: Wedding ideas gallery",
      "Make vendor sign-up shorter",
    ]);
    expect(a.start[0].why).toContain("20 of 309 visits");
    expect(a.start[0].early).toBe(false);
    expect(a.start[1].early).toBe(true);
  });

  it("says what to stop", () => {
    expect(a.stop[0].why).toBe("Facebook brought 91 visits, but people stayed about 7s and there was 1 sign-up.");
    expect(a.stop[1].why).toContain("Everyone who started on an article");
  });

  it("compares with the time before only when it was all counted", () => {
    const at60 = growthAdvice({ ...real, counting_since: "2026-10-01T00:00:00Z" }, pages, NOW);
    expect(at60.story[2]).toBe("Total visits are flat compared with the 30 days before.");
    const partial = growthAdvice({ ...real, counting_since: "2026-12-10T00:00:00Z" }, pages, NOW);
    expect(partial.story).toHaveLength(2);
    expect(partial.start[0].why).not.toContain("before");
  });

  it("stays quiet when there is too little to go on", () => {
    const thin: GrowthSignals = { days: 7, counting_since: null, audiences: [], channels: [], articles: { visits: 0, signups: 0, one_page: 0, secs: 0 } };
    expect(growthAdvice(thin, [], NOW)).toEqual({ story: [], start: [], stop: [] });
  });
});
