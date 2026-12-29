import { describe, expect, it } from "vitest";
import { canonicalCategory, sortCategories } from "./categories";

describe("sortCategories", () => {
  it("puts commonly hired categories before niche ones, whatever the listing counts", () => {
    const values = ["Cigar roller", "Cigar roller", "Cigar roller", "Photography", "Venue", "Florist"];
    expect(sortCategories(values)).toEqual(["Venue", "Photography", "Florist", "Cigar roller"]);
  });

  it("keeps an unknown category, after the known ones, by listing count", () => {
    const values = ["Balloon art", "Ice sculptor", "Ice sculptor", "Live painter", null];
    expect(sortCategories(values)).toEqual(["Live painter", "Ice sculptor", "Balloon art"]);
  });
});

describe("canonicalCategory", () => {
  it("folds other names into the directory's own types and keeps unknown ones", () => {
    expect(canonicalCategory("Photographer")).toBe("Photography");
    expect(canonicalCategory(" hair and  makeup artist ")).toBe("Hair & makeup");
    expect(canonicalCategory("dj")).toBe("DJ");
    expect(canonicalCategory("Falconry")).toBe("Falconry");
    expect(canonicalCategory("  ")).toBeNull();
  });
});
