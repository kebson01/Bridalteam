/**
 * Vendor categories, most commonly hired first, for the type filter on
 * /vendors.
 *
 * This is how often couples book each kind of vendor, not how many listings we
 * hold: listing counts follow whoever we have signed up so far, while a couple
 * scanning the row wants the venue and the photographer before the cigar
 * roller. The order is editorial -- adjust it here.
 *
 * A category missing from this list still shows, after every listed one,
 * ordered by how many listings use it (then alphabetically).
 */
export const CATEGORY_ORDER = [
  "Venue",
  "Photography",
  "Caterer",
  "Officiant",
  "Florist",
  "Hair & makeup",
  "DJ",
  "Cake & dessert",
  "Wedding planner",
  "Videography",
  "Bridal salon",
  "Transportation",
  "Rentals",
  "Band",
  "Jeweler",
  "Alterations",
  "Stationery",
  "Photo booth",
  "Lighting",
  "Decor",
  "Bar service",
  "Ceremony music",
  "Dance lessons",
  "Dessert cart",
  "Travel agent",
  "Hora loca",
  "Valet parking",
  "Restrooms",
  "Security",
  "AV production",
  "Event staffing",
  "Fireworks",
  "Cigar roller",
  "Live painter",
];

/**
 * Other names for the types above, from the years the sign-up form took free
 * text. "Photographer (1)" beside "Photography (152)" hid that one vendor from
 * everyone who picked Photography.
 */
const ALIASES: Record<string, string> = {
  photographer: "Photography",
  photographers: "Photography",
  "wedding photographer": "Photography",
  "wedding photography": "Photography",
  videographer: "Videography",
  "wedding videographer": "Videography",
  catering: "Caterer",
  "cocktail catering": "Bar service",
  "mobile bar": "Bar service",
  bartender: "Bar service",
  bartending: "Bar service",
  "hair and makeup": "Hair & makeup",
  "hair and makeup artist": "Hair & makeup",
  "hair & makeup artist": "Hair & makeup",
  "makeup artist": "Hair & makeup",
  "hair stylist": "Hair & makeup",
  florals: "Florist",
  flowers: "Florist",
  cake: "Cake & dessert",
  cakes: "Cake & dessert",
  bakery: "Cake & dessert",
  dessert: "Cake & dessert",
  desserts: "Cake & dessert",
  planner: "Wedding planner",
  "event planner": "Wedding planner",
  "wedding planning": "Wedding planner",
  "wedding venue": "Venue",
  "photo booths": "Photo booth",
  "photo booth rental": "Photo booth",
  "ballroom dance studio- wedding dance": "Dance lessons",
  "dance studio": "Dance lessons",
};

const BY_NAME = new Map(CATEGORY_ORDER.map((c) => [c.toLowerCase(), c]));

/** The directory's name for a type, or the vendor's own words when we don't know them. */
export function canonicalCategory(value: string | null | undefined): string | null {
  const v = (value ?? "").replace(/\s+/g, " ").trim();
  if (!v) return null;
  const k = v.toLowerCase();
  return BY_NAME.get(k) ?? ALIASES[k] ?? v;
}

const RANK = new Map(CATEGORY_ORDER.map((c, i) => [c.toLowerCase(), i]));

/** Distinct categories from the given values, most commonly hired first. */
export function sortCategories(values: (string | null | undefined)[]): string[] {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  const rank = (c: string) => RANK.get(c.toLowerCase()) ?? Infinity;
  return [...counts.keys()].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      counts.get(b)! - counts.get(a)! ||
      a.localeCompare(b),
  );
}
