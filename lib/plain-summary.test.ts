import { describe, expect, it } from "vitest";
import { plainPageName, plainSummary } from "./plain-summary";

const data = {
  totals: { visits: 413, signup_visits: 13 },
  top_pages: [
    { path: "/", visits: 88, avg_seconds: 17 },
    { path: "/v/[id]", visits: 77, avg_seconds: 10 },
    { path: "/claim/[token]", visits: 45, avg_seconds: 700 },
    { path: "/auth/signup", visits: 40, avg_seconds: 90 },
    { path: "/inspiration", visits: 14, avg_seconds: 100 },
    { path: "/blog/tiny", visits: 2, avg_seconds: 900 },
  ],
  exit_pages: [
    { path: "/v/[id]", visits: 70 },
    { path: "/", visits: 67 },
    { path: "/inspiration", visits: 8 },
  ],
};

describe("plainSummary", () => {
  const s = plainSummary(data);

  it("names the pages people stay on, ignoring tiny samples and email links", () => {
    expect(s.liked).toEqual([{ page: "Wedding ideas gallery", text: "People stay about 1m 40s. 14 visits." }]);
  });

  it("puts lost sign-ups first, then the pages most people leave from", () => {
    expect(s.lost.map((l) => l.page)).toEqual(["Sign-up page", "Vendor pages", "Home page"]);
    expect(s.lost[0].text).toBe("40 visits got here, and at least 27 left without making an account.");
    expect(s.lost[1].text).toContain("9 out of 10");
  });

  it("says nothing when there isn't enough to go on", () => {
    expect(plainSummary({ totals: { visits: 3, signup_visits: 0 }, top_pages: [{ path: "/", visits: 3, avg_seconds: 50 }], exit_pages: [] })).toEqual({ liked: [], lost: [] });
  });
});

describe("plainPageName", () => {
  it("reads like a person would say it", () => {
    expect(plainPageName("/")).toBe("Home page");
    expect(plainPageName("/blog/realistic-wedding-budget")).toBe("Blog: Realistic wedding budget");
    expect(plainPageName("/something")).toBe("/something");
  });
});
