import { describe, expect, it } from "vitest";
import { homeTimeline, missingTimelineTasks, usableWeddingDate, yearFrom } from "./home-start";

const TODAY = "2026-12-30";

describe("home timeline", () => {
  it("uses tasks that exist in the plan template", () => {
    expect(missingTimelineTasks()).toEqual([]);
  });

  it("dates every card from the wedding date", () => {
    const cards = homeTimeline("2027-12-11", TODAY);
    expect(cards.map((c) => c.when)).toEqual([
      "By Jan 15, 2027",
      "By Mar 16, 2027",
      "By Apr 15, 2027",
      "By May 15, 2027",
      "By Aug 13, 2027",
      "By Aug 13, 2027",
    ]);
  });

  it("says Now when a task is already due", () => {
    expect(homeTimeline("2027-06-01", TODAY)[0].when).toBe("Now");
  });

  it("ignores past dates, half-typed years and empty fields", () => {
    for (const d of ["", "0002-12-11", "2026-12-29", "2099-01-01", "2027-02-30"]) {
      expect(usableWeddingDate(d, TODAY)).toBe(false);
    }
    expect(usableWeddingDate(TODAY, TODAY)).toBe(true);
    expect(usableWeddingDate(yearFrom(TODAY), TODAY)).toBe(true);
  });
});
