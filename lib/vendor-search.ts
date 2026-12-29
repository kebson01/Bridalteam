import { coversPlace, placeNames } from "@/lib/areas";

/**
 * Free-text search over the vendor directory.
 *
 * The search used to look for the whole phrase inside one field, so the
 * example in its own placeholder, "photographer in Fort Lauderdale", found
 * nothing: no listing contains those words in that order. Now the phrase is
 * read the way a couple means it:
 *
 *  - a kind of vendor ("photographer") matches that type, or a business with
 *    those words in its name. Not descriptions: plenty of venues mention
 *    photographers.
 *  - a place ("Fort Lauderdale") matches vendors there, vendors who cover the
 *    whole region around it, and listings that name it.
 *  - every other word has to appear somewhere in the listing.
 */

export interface SearchableVendor {
  business_name: string;
  category: string | null;
  description: string | null;
  city: string | null;
  region: string | null;
}

/** Words that carry no meaning in a search of a Florida wedding directory. */
const NOISE = new Set(
  "a an and at around by for from i in me my near need of on or our the to with wedding weddings vendor vendors florida fl".split(" "),
);

/**
 * What couples type -> the types it means. Phrases are in the singular;
 * plurals are handled by singular(). A type's own name always works too, so
 * only the other words for it are listed here.
 */
const TYPE_WORDS: [string, string[]][] = [
  ["photographer", ["Photography", "Photographer"]],
  ["photography", ["Photography", "Photographer"]],
  ["photo", ["Photography", "Photographer", "Photo booth"]],
  ["photobooth", ["Photo booth"]],
  ["videographer", ["Videography"]],
  ["video", ["Videography"]],
  ["cinematographer", ["Videography"]],
  ["catering", ["Caterer", "Cocktail Catering"]],
  ["caterer", ["Caterer", "Cocktail Catering"]],
  ["flower", ["Florist"]],
  ["floral", ["Florist"]],
  ["hair", ["Hair & makeup", "Hair and Makeup artist"]],
  ["hair stylist", ["Hair & makeup", "Hair and Makeup artist"]],
  ["hairstylist", ["Hair & makeup", "Hair and Makeup artist"]],
  ["makeup", ["Hair & makeup", "Hair and Makeup artist"]],
  ["makeup artist", ["Hair & makeup", "Hair and Makeup artist"]],
  ["hair makeup", ["Hair & makeup", "Hair and Makeup artist"]],
  ["hair makeup artist", ["Hair & makeup", "Hair and Makeup artist"]],
  ["disc jockey", ["DJ"]],
  ["cake", ["Cake & dessert"]],
  ["bakery", ["Cake & dessert"]],
  ["baker", ["Cake & dessert"]],
  ["dessert", ["Cake & dessert", "Dessert cart", "Dessert"]],
  ["planner", ["Wedding planner"]],
  ["coordinator", ["Wedding planner"]],
  ["bridal shop", ["Bridal salon"]],
  ["bridal dress", ["Bridal salon"]],
  ["dress", ["Bridal salon"]],
  ["gown", ["Bridal salon"]],
  ["limo", ["Transportation"]],
  ["limousine", ["Transportation"]],
  ["rental", ["Rentals"]],
  ["live music", ["Band", "Ceremony music"]],
  ["musician", ["Band", "Ceremony music"]],
  ["jewelry", ["Jeweler"]],
  ["seamstress", ["Alterations"]],
  ["tailor", ["Alterations"]],
  ["invitation", ["Stationery"]],
  ["bartender", ["Bar service"]],
  ["bartending", ["Bar service"]],
  ["dance", ["Dance lessons"]],
  ["valet", ["Valet parking"]],
];

/** Lowercase words, accents and punctuation removed: "Michelle's Décor" -> michelles decor. */
export function searchWords(text: string | null | undefined): string[] {
  return (text ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’.]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** Drops a plural s. Words are compared by prefix, so "dres" still finds "dress". */
const singular = (w: string) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w);

/** NOISE dropped, so "hair and makeup" and "Hair & makeup" are one phrase. */
const phraseWords = (text: string) => searchWords(text).filter((w) => !NOISE.has(w)).map(singular);

/** "ft", "ft." and "fort" are one word, as are "st", "st." and "saint". */
const PLACE_SPELLING: Record<string, string> = { ft: "fort", saint: "st" };
const spell = (w: string) => PLACE_SPELLING[w] ?? w;

/** Place words -> the spellings of it the area maps hold ("st petersburg", "saint petersburg"). */
const PLACES = new Map<string, string[]>();
for (const name of placeNames()) {
  const k = searchWords(name).map(spell).join(" ");
  PLACES.set(k, [...(PLACES.get(k) ?? []), name]);
}
const LONGEST_PLACE = Math.max(...[...PLACES.keys()].map((k) => k.split(" ").length));

interface Indexed {
  name: string[];
  place: string[];
  all: string[];
  /** Everything as one padded string, for finding a place named in the text. */
  text: string;
}

// Listings are searched on every keystroke, so each is split into words once.
const INDEX = new WeakMap<SearchableVendor, Indexed>();
function indexed(v: SearchableVendor): Indexed {
  let i = INDEX.get(v);
  if (!i) {
    const name = searchWords(v.business_name).map(spell);
    const place = searchWords(v.city).map(spell);
    const all = [...name, ...searchWords(v.category), ...place, ...searchWords(v.region), ...searchWords(v.description).map(spell)];
    i = { name, place, all, text: ` ${all.join(" ")} ` };
    INDEX.set(v, i);
  }
  return i;
}

const hasAll = (words: string[], wanted: string[]) => wanted.every((w) => words.some((x) => x.startsWith(w)));

type Test = (v: SearchableVendor) => boolean;

/**
 * Turns a search into a test for one listing. `categories` are the types the
 * directory holds, so a new type is searchable by name without a change here.
 */
export function buildSearch(query: string, categories: readonly string[]): Test {
  // "florida" is noise alone but part of "south florida", so places are looked
  // for before noise is dropped.
  const words = searchWords(query).map(spell);
  if (words.length === 0) return () => true;

  const types = new Map<string, Set<string>>();
  const addType = (phrase: string, cats: string[]) => {
    if (!phrase) return;
    const set = types.get(phrase) ?? new Set<string>();
    for (const c of cats) set.add(c);
    types.set(phrase, set);
  };
  for (const c of categories) addType(phraseWords(c).join(" "), [c]);
  for (const [phrase, cats] of TYPE_WORDS) addType(phraseWords(phrase).join(" "), cats);

  const tests: Test[] = [];
  const rest: string[] = [];
  for (let i = 0; i < words.length; ) {
    let used = 0;
    for (let n = Math.min(LONGEST_PLACE, words.length - i); n > 0 && !used; n--) {
      const phrase = words.slice(i, i + n);
      const names = PLACES.get(phrase.join(" "));
      if (!names) continue;
      used = n;
      tests.push((v) => {
        const x = indexed(v);
        return hasAll(x.place, phrase) || x.text.includes(` ${phrase.join(" ")} `) || names.some((p) => coversPlace(v.city, p));
      });
    }
    if (!used) {
      rest.push(words[i]!);
      used = 1;
    } else {
      rest.push(""); // keeps "photo Miami booth" from reading as "photo booth"
    }
    i += used;
  }

  const left = rest.filter((w) => !NOISE.has(w)).map((w) => singular(w));
  for (let i = 0; i < left.length; ) {
    if (!left[i]) {
      i++;
      continue;
    }
    let used = 0;
    for (let n = Math.min(3, left.length - i); n > 0 && !used; n--) {
      const phrase = left.slice(i, i + n);
      const cats = types.get(phrase.join(" "));
      if (!cats) continue;
      used = n;
      tests.push((v) => (v.category !== null && cats.has(v.category)) || hasAll(indexed(v).name, phrase));
    }
    if (!used) {
      const word = left[i]!;
      tests.push((v) => hasAll(indexed(v).all, [word]));
      used = 1;
    }
    i += used;
  }

  return (v) => tests.every((t) => t(v));
}

/**
 * Listings whose business name matches, best first: for a vendor looking for
 * their own page on /for-vendors. Spacing and punctuation don't matter, so
 * "FireWater Bars" finds "Fire Water Bars".
 */
export function findByName<T extends SearchableVendor>(vendors: readonly T[], query: string): T[] {
  const words = searchWords(query).map(spell);
  const joined = words.join("");
  if (joined.length < 2) return [];
  const significant = words.filter((w) => !["the", "and", "of", "by", "llc", "inc"].includes(w));
  const score = (v: T) => {
    const name = indexed(v).name;
    const flat = name.join("");
    if (flat === joined) return 3;
    if (flat.startsWith(joined)) return 2;
    if (flat.includes(joined) || (significant.length > 0 && hasAll(name, significant))) return 1;
    return 0;
  };
  return vendors
    .map((v) => ({ v, s: score(v) }))
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s || a.v.business_name.localeCompare(b.v.business_name))
    .map((r) => r.v);
}
