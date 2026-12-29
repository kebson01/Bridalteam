/**
 * Does a work email prove someone belongs to a listed business?
 *
 * An inbox at the business's own domain (maria@herflorist.com for a listing
 * whose website is herflorist.com) is good proof. This decides when that holds
 * and, when it doesn't, why a person should look. When unsure, it says no: a
 * wrong "no" costs a review, a wrong "yes" gives a business page away.
 */

export type ReviewReason =
  | "free_email"
  | "no_website"
  | "shared_site"
  | "chain"
  | "domain_mismatch"
  | "multiple_listings"
  | "has_contact_email"
  | "reversed_before"
  | "already_sent"
  | "daily_cap"
  | "send_failed";

/** Mail anyone can sign up for: says nothing about the business. */
const FREE_MAIL = new Set([
  "gmail.com", "googlemail.com", "yahoo.com", "ymail.com", "rocketmail.com", "hotmail.com", "outlook.com",
  "live.com", "msn.com", "icloud.com", "me.com", "mac.com", "aol.com", "aim.com", "proton.me", "protonmail.com",
  "pm.me", "gmx.com", "gmx.net", "mail.com", "zoho.com", "zohomail.com", "yandex.com", "fastmail.com", "hey.com",
  "tutanota.com", "duck.com", "comcast.net", "xfinity.com", "att.net", "bellsouth.net", "sbcglobal.net",
  "verizon.net", "cox.net", "charter.net", "spectrum.net", "earthlink.net", "embarqmail.com", "centurylink.net",
  "optonline.net", "windstream.net", "rr.com", "mail.ru", "qq.com",
]);

/** Sites that host many businesses' pages. An address there is the platform's, not the vendor's. */
const SHARED_SITES = [
  "facebook.com", "fb.com", "instagram.com", "tiktok.com", "youtube.com", "youtu.be", "linkedin.com", "pinterest.com",
  "x.com", "twitter.com", "threads.net", "linktr.ee", "beacons.ai", "bio.site", "theknot.com", "weddingwire.com",
  "zola.com", "yelp.com", "google.com", "goo.gl", "business.site", "wix.com", "wixsite.com", "squarespace.com",
  "square.site", "squareup.com", "weebly.com", "wordpress.com", "blogspot.com", "tumblr.com", "godaddysites.com",
  "myshopify.com", "shopify.com", "canva.com", "canva.link", "canva.site", "carrd.co", "webflow.io", "github.io",
  "strikingly.com", "jimdosite.com", "site123.me", "smugmug.com", "pixieset.com", "zenfolio.com", "pic-time.com",
  "mypixieset.com", "etsy.com", "eventbrite.com", "eventective.com", "peerspace.com", "gigsalad.com", "thebash.com",
  "thumbtack.com", "bark.com", "vagaro.com", "styleseat.com", "booksy.com", "fresha.com", "glossgenius.com",
  "perfectvenue.com", "tripleseat.com", "honeybook.com", "soundcloud.com", "bandcamp.com", "invitations.com",
  "mappop.com", "amp.pr", "bit.ly", "bridalteam.com",
];

/** Organisations with many locations or many unrelated staff, where an employee isn't the listing's owner. */
const CHAINS = [
  "marriott.com", "ritzcarlton.com", "editionhotels.com", "hilton.com", "doubletree.com", "hyatt.com", "ihg.com",
  "holidayinnclub.com", "wyndham.com", "wyndhamhotels.com", "choicehotels.com", "bestwestern.com", "accor.com",
  "sofitel.com", "radissonhotels.com", "fourseasons.com", "loewshotels.com", "omnihotels.com", "sonesta.com",
  "hardrock.com", "opalcollection.com", "kimptonhotels.com", "1hotels.com", "margaritavilleresorts.com",
  "invitedclubs.com", "clubcorp.com", "troon.com", "lessings.com", "disney.com", "disneyworld.com",
  "disneyweddings.com", "universalorlando.com", "davidsbridal.com", "menswearhouse.com", "diamondsdirect.com",
  "kay.com", "jared.com", "zales.com", "nothingbundtcakes.com", "fredastaire.com", "arthurmurray.com", "michaels.com",
  "partycity.com", "publix.com", "costco.com", "walmart.com", "target.com", "floridastateparks.org",
];

const HOST = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/;

/** Governments, schools and the military: thousands of staff share the domain. */
const PUBLIC_BODY = /\.(gov|edu|mil)$|\.[a-z]{2}\.us$/;

const under = (host: string, list: string[]) => list.some((d) => host === d || host.endsWith(`.${d}`));

/**
 * The website's host, without www. Null when it isn't a usable web address.
 * Parsed by the URL parser rather than a regex, so "https://a.com@b.com" gives
 * the host a browser would really open.
 */
export function websiteDomain(website: string | null | undefined): string | null {
  const raw = (website ?? "").trim().toLowerCase();
  if (!raw) return null;
  let host: string;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//.test(raw) ? raw : `https://${raw}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    host = url.hostname.replace(/\.$/, "");
  } catch {
    return null;
  }
  const bare = host.replace(/^www\d*\./, "");
  return HOST.test(bare) ? bare : null;
}

export type WorkEmailCheck = { domain: string; reason: null } | { domain: string | null; reason: ReviewReason };

/** Whether `email` is at the listing's own domain. A null reason means yes. */
export function checkWorkEmail(email: string, website: string | null | undefined): WorkEmailCheck {
  const site = websiteDomain(website);
  if (!site) return { domain: null, reason: "no_website" };
  if (under(site, SHARED_SITES) || under(site, [...FREE_MAIL])) return { domain: site, reason: "shared_site" };
  if (under(site, CHAINS) || PUBLIC_BODY.test(site)) return { domain: site, reason: "chain" };
  const at = email.trim().toLowerCase().split("@");
  const mail = at.length === 2 ? at[1] : "";
  if (FREE_MAIL.has(mail)) return { domain: site, reason: "free_email" };
  // Exact match only. Subdomains can belong to someone else (a page on a host
  // we don't know about), so those go to a person.
  return mail === site ? { domain: site, reason: null } : { domain: site, reason: "domain_mismatch" };
}
