import { describe, expect, it } from "vitest";
import { buildSearch, findByName, type SearchableVendor } from "./vendor-search";

const v = (business_name: string, category: string | null, city: string | null, description: string | null = null): SearchableVendor => ({
  business_name,
  category,
  city,
  region: "FL",
  description,
});

const VENDORS = [
  v("Las Olas Portraits", "Photography", "Fort Lauderdale"),
  v("Gables Grooms", "Photography", "Coral Gables"),
  v("Sunny Days", "Photography", "South Florida"),
  v("Lake Light", "Photography", "Orlando"),
  v("Snap Happy", "Photo booth", "Fort Lauderdale"),
  v("Harbor Hall", "Venue", "Fort Lauderdale", "Our photographer partners love the rustic barn."),
  v("Michelle's Décor & Flowers", "Florist", "St Petersburg"),
  v("The Petal Barn", "Florist", "Davie", "Serving Fort Lauderdale and beyond."),
  v("Glam Squad", "Hair & makeup", "Miami Beach"),
  v("Odd One", "Live painter", null),
];
const CATEGORIES = [...new Set(VENDORS.map((x) => x.category!))];
const search = (q: string) => VENDORS.filter(buildSearch(q, CATEGORIES)).map((x) => x.business_name);

describe("directory search", () => {
  it("reads a type and a place, and includes vendors who cover the region", () => {
    // Not the venue whose description mentions photographers.
    expect(search("photographer in Fort Lauderdale")).toEqual(["Las Olas Portraits", "Sunny Days"]);
    expect(search("Ft. Lauderdale wedding photographers")).toEqual(["Las Olas Portraits", "Sunny Days"]);
    expect(search("photographer orlando")).toEqual(["Lake Light"]);
  });

  it("knows counties and metros", () => {
    expect(search("photographers in Broward")).toEqual(["Las Olas Portraits", "Sunny Days"]);
    expect(search("photographer South Florida")).toEqual(["Las Olas Portraits", "Gables Grooms", "Sunny Days"]);
  });

  it("tells a photo booth from a photographer", () => {
    expect(search("photo booth")).toEqual(["Snap Happy"]);
  });

  it("accepts the everyday words for a type", () => {
    expect(search("flowers")).toEqual(["Michelle's Décor & Flowers", "The Petal Barn"]);
    expect(search("hair and makeup artists in miami")).toEqual(["Glam Squad"]);
    expect(search("live painter")).toEqual(["Odd One"]);
    expect(search("rustic barn venue")).toEqual(["Harbor Hall"]);
  });

  it("finds a place named in a listing's description", () => {
    expect(search("florist fort lauderdale")).toEqual(["The Petal Barn"]);
  });

  it("still finds a business by name, however it is typed", () => {
    expect(search("michelles decor")).toEqual(["Michelle's Décor & Flowers"]);
    expect(search("the petal barn")).toEqual(["The Petal Barn"]);
    expect(search("glam")).toEqual(["Glam Squad"]);
    expect(search("saint petersburg florist")).toEqual(["Michelle's Décor & Flowers"]);
  });

  it("filters nothing for a search that says nothing", () => {
    expect(search("  ")).toHaveLength(VENDORS.length);
    expect(search("wedding vendors in Florida")).toHaveLength(VENDORS.length);
    expect(search("zzz")).toEqual([]);
  });
});

describe("finding your own business", () => {
  const find = (q: string) => findByName(VENDORS, q).map((x) => x.business_name);
  it("ignores spacing and punctuation, and puts the exact name first", () => {
    expect(find("GlamSquad")).toEqual(["Glam Squad"]);
    expect(find("Petal Barn LLC")).toEqual(["The Petal Barn"]);
    expect(find("michelles")).toEqual(["Michelle's Décor & Flowers"]);
  });
  it("matches names only, and needs more than a letter", () => {
    expect(find("photography")).toEqual([]);
    expect(find("g")).toEqual([]);
    expect(find("the")).toEqual(["The Petal Barn"]);
  });
});
