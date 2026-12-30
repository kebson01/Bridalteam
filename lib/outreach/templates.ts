import { SITE_URL } from "@/lib/site";
import { TIERS } from "@/lib/tiers";

/**
 * The three campaign emails: the first message, a follow-up a week later,
 * and a final note 15 days after that. Nothing is sent after the final note.
 *
 * Written to VENDOR-OUTREACH.md's rules: honest about reach (no promised
 * bookings), short, one clear action, and an easy way out. Plain text is the
 * main part; the HTML part is the same words with links and two images, the
 * logo and name in the signature. No tracking pixels of our own (Resend's open tracking
 * is a setting on the domain, off by default).
 *
 * The emails come from the business: "we", signed Bridal Team, and never a
 * person's name.
 *
 * Every message carries what CAN-SPAM requires: who it's from, why they got
 * it, a working unsubscribe link and a physical postal address.
 */

export interface VendorForEmail {
  businessName: string;
  category: string | null;
  city: string | null;
  /** Published listings have a public page to point at; drafts don't. */
  published: boolean;
  orgId: string;
  email: string;
}

export interface EmailLinks {
  claimUrl: string;
  unsubscribeUrl: string;
}

export interface EmailSettings {
  /** Shown in the signature. The same address replies go to. */
  contactEmail: string;
  mailingAddress: string;
  offerPro: boolean;
}

export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** "under Photography in Fort Lauderdale"-style phrase, from whatever is known. */
function describe(v: VendorForEmail): string {
  const where = v.city ? ` in ${v.city}` : "";
  return v.category ? `, under ${v.category}${where}` : where;
}

const pageUrl = (v: VendorForEmail) => `${SITE_URL}/v/${v.orgId}`;

/**
 * The "Find us on Bridal Team" badge (lib/vendor-badge.ts) is on the vendor
 * dashboard, so it's only theirs once the page is claimed. Described in words
 * rather than shown.
 */
const BADGE_LINE =
  `Once it's claimed, your dashboard also has a small "Find us on Bridal Team" badge you can paste ` +
  `onto your own website, so couples who find you there can see your page and reach you.`;

function proOffer(s: EmailSettings): string | null {
  if (!s.offerPro) return null;
  return (
    `Because you'd be one of our first vendors, claiming also gets you our Pro plan free for a year ` +
    `(normally $${TIERS.pro.priceMonthly} a month): couples can message you through your page, ` +
    `you can see how many people view it, and you can add as many photos as you like.`
  );
}

/** "Bridal Team, <address>", without doubling the name when the address already starts with it. */
export function postalLine(mailingAddress: string): string {
  const a = mailingAddress.trim();
  return /^bridal team\b/i.test(a) ? a : `Bridal Team, ${a}`;
}

function footer(v: VendorForEmail, l: EmailLinks, s: EmailSettings): { text: string; html: string } {
  const why =
    `You're getting this because ${v.email} is the public contact address for ${v.businessName}. ` +
    `We send one email and at most two follow-ups.`;
  return {
    text: `--\n${why}\nUnsubscribe or remove your listing: ${l.unsubscribeUrl}\n${postalLine(s.mailingAddress)}`,
    html:
      `<hr style="border:none;border-top:1px solid #ddd;margin:28px 0 12px">` +
      `<p style="font-size:12px;color:#777;line-height:1.5">${esc(why)}<br>` +
      `<a href="${esc(l.unsubscribeUrl)}" style="color:#777">Unsubscribe or remove your listing</a><br>` +
      `${esc(postalLine(s.mailingAddress))}</p>`,
  };
}

function wrap(paragraphs: string[], foot: string): string {
  return (
    `<div style="font-family:'Trebuchet MS',Arial,sans-serif;font-size:15px;line-height:1.55;color:#222;max-width:560px">` +
    paragraphs.map((p) => `<p style="margin:0 0 14px">${p}</p>`).join("") +
    foot +
    `</div>`
  );
}

const link = (href: string, label: string) => `<a href="${esc(href)}" style="color:#c35004">${esc(label)}</a>`;

const SIGNATURE_TAGLINE = "Helping Florida couples find wedding vendors like you.";
// Written out rather than built from SITE_URL: a picture has to load from the
// live site even when an email is rendered somewhere else.
const LOGO_URL = "https://bridalteam.com/brand/email-logo.png";
/** The name and tagline drawn in Jost, the site's heading font, which email programs can't load. */
const NAME_URL = "https://bridalteam.com/brand/email-name-vendors.png";
const INSTAGRAM_URL = "https://www.instagram.com/bridalteam";
const FACEBOOK_URL = "https://www.facebook.com/bridalteam";

/**
 * The same signature as the vendors@ inbox: logo and orange line on the left,
 * then the name and tagline, email, website and social links. The pictures'
 * alt text is styled, so it still reads as a signature with images blocked.
 */
function signature(s: EmailSettings): { text: string; html: string } {
  const sans = "font-family:'Trebuchet MS',Arial,sans-serif";
  const a = (href: string, label: string) =>
    `<a href="${esc(href)}" style="color:#222222;text-decoration:none;border-bottom:1px solid #f36705">${esc(label)}</a>`;
  return {
    text:
      `Bridal Team\n${SIGNATURE_TAGLINE}\n${s.contactEmail} | bridalteam.com\n` +
      `Instagram: ${INSTAGRAM_URL}\nFacebook: ${FACEBOOK_URL}`,
    html:
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 0;width:100%"><tr>` +
      `<td width="91" valign="middle" style="width:91px;padding:0 14px 0 0"><img src="${LOGO_URL}" width="91" height="112" alt="" style="display:block;width:91px;height:112px;border:0"></td>` +
      `<td valign="middle" style="${sans};font-size:14px;line-height:24px;color:#222222">` +
      `<img src="${NAME_URL}" width="399" alt="Bridal Team. ${SIGNATURE_TAGLINE}" style="display:block;width:100%;max-width:399px;height:auto;margin:0 0 4px;border:0;${sans};font-size:16px;line-height:22px;color:#222222">` +
      `<div>${a(`mailto:${s.contactEmail}`, s.contactEmail)} &nbsp;|&nbsp; ${a(SITE_URL, "bridalteam.com")}</div>` +
      `<div>${a(INSTAGRAM_URL, "Instagram")} &nbsp;|&nbsp; ${a(FACEBOOK_URL, "Facebook")}</div>` +
      `</td></tr></table>`,
  };
}

export function firstEmail(v: VendorForEmail, l: EmailLinks, s: EmailSettings): RenderedEmail {
  const name = v.businessName;
  const offer = proOffer(s);
  const foot = footer(v, l, s);

  const intro =
    `We're Bridal Team, a wedding planning site for couples in Florida. ` +
    `${name} already has a free listing with us${describe(v)}.`;
  const listingText = v.published
    ? `Here's your page as couples see it: ${pageUrl(v)}`
    : `Your page is ready but not public yet. Claim it to check the details and publish it.`;
  const claimText =
    `Claiming it is free, needs no card and takes a couple of minutes. You can fix anything we got wrong ` +
    `and add a description and photos:`;
  const honest =
    `To be straight with you: we're new, so we can't promise you bookings. What you get is a page you ` +
    `control, listed in our directory and visible to Google, at no cost.`;
  const out = `If you'd rather not be listed at all, use the link at the bottom and we'll take your page down.`;

  const text = [
    `Hi ${name} team,`,
    intro,
    listingText,
    `${claimText}\n${l.claimUrl}`,
    BADGE_LINE,
    honest,
    ...(offer ? [offer] : []),
    out,
    signature(s).text,
    foot.text,
  ].join("\n\n");

  const html = wrap(
    [
      `Hi ${esc(name)} team,`,
      esc(intro),
      v.published
        ? `Here's your page as couples see it: ${link(pageUrl(v), pageUrl(v).replace(/^https?:\/\//, ""))}`
        : esc(listingText),
      `${esc(claimText)}<br>${link(l.claimUrl, `Claim ${name}'s page`)}`,
      esc(BADGE_LINE),
      esc(honest),
      ...(offer ? [esc(offer)] : []),
      esc(out),
    ],
    signature(s).html + foot.html,
  );

  return { subject: `${name} is on Bridal Team. Want to claim it?`, text, html };
}

export function followUpEmail(v: VendorForEmail, l: EmailLinks, s: EmailSettings): RenderedEmail {
  const name = v.businessName;
  const foot = footer(v, l, s);
  // Not "the last email": a final note follows 15 days later for anyone who
  // hasn't claimed. Vendors who were told this one was the last (before the
  // final note existed) never get it; see run.ts.
  const body1 = `Just following up on our note last week. Your free page on Bridal Team is still waiting for you:`;
  const body2 =
    `Claiming it lets you correct your details, add photos and get a "Find us on Bridal Team" badge ` +
    `for your own website. It's free and needs no card.` +
    (s.offerPro ? ` The free year of Pro we mentioned still stands.` : "");
  const body3 = `If it's not for you, no problem. Use the link at the bottom and you won't hear from us again.`;

  const text = [
    `Hi ${name} team,`,
    `${body1}\n${l.claimUrl}`,
    body2,
    body3,
    signature(s).text,
    foot.text,
  ].join("\n\n");

  const html = wrap(
    [
      `Hi ${esc(name)} team,`,
      `${esc(body1)}<br>${link(l.claimUrl, `Claim ${name}'s page`)}`,
      esc(body2),
      esc(body3),
    ],
    signature(s).html + foot.html,
  );

  return { subject: `Following up: ${name} on Bridal Team`, text, html };
}

/** The final note, 15 days after the follow-up. Short, and the last email this vendor gets. */
export function finalEmail(v: VendorForEmail, l: EmailLinks, s: EmailSettings): RenderedEmail {
  const name = v.businessName;
  const foot = footer(v, l, s);
  const body1 = `One last note about ${name}'s free page on Bridal Team, in case our earlier emails got buried. You can still claim it here:`;
  const body2 =
    `It takes a couple of minutes and needs no card. Once it's yours you can fix your details and add ` +
    `photos and a description.` +
    (s.offerPro ? ` The free year of Pro comes with it.` : "");
  const body3 = `Either way, this is the last email you'll get from us about it. Thanks for reading.`;

  const text = [
    `Hi ${name} team,`,
    `${body1}\n${l.claimUrl}`,
    body2,
    body3,
    signature(s).text,
    foot.text,
  ].join("\n\n");

  const html = wrap(
    [
      `Hi ${esc(name)} team,`,
      `${esc(body1)}<br>${link(l.claimUrl, `Claim ${name}'s page`)}`,
      esc(body2),
      esc(body3),
    ],
    signature(s).html + foot.html,
  );

  return { subject: `Last note: ${name} on Bridal Team`, text, html };
}

/** Paragraphs and the claim link, laid out like the emails above. */
function websiteEmail(v: VendorForEmail, l: EmailLinks, s: EmailSettings, subject: string, beforeLink: string[], afterLink: string[]): RenderedEmail {
  const foot = footer(v, l, s);
  const greeting = `Hi ${v.businessName} team,`;
  const lead = beforeLink.slice(0, -1);
  const ask = beforeLink[beforeLink.length - 1];
  return {
    subject,
    text: [greeting, ...lead, `${ask}\n${l.claimUrl}`, ...afterLink, signature(s).text, foot.text].join("\n\n"),
    html: wrap(
      [
        esc(greeting),
        ...lead.map(esc),
        `${esc(ask)}<br>${link(l.claimUrl, `Claim ${v.businessName}'s page`)}`,
        ...afterLink.map(esc),
      ],
      signature(s).html + foot.html,
    ),
  };
}

/**
 * The follow-up for a vendor we've checked has no website of their own
 * (vendor_outreach.pitch_website). Sent in place of followUpEmail, never as
 * well as it. Publishing a website needs Pro, so run.ts only uses this when
 * the campaign is giving Pro away, and the price after that year is stated.
 */
export function websiteFollowUpEmail(v: VendorForEmail, l: EmailLinks, s: EmailSettings): RenderedEmail {
  return websiteEmail(
    v,
    l,
    s,
    `A free website for ${v.businessName}`,
    [
      `We wrote last week about your free page on Bridal Team. We didn't mention that it also comes with a website builder.`,
      `We couldn't find a website for you. If you don't have one, you can claim your page, add a description and photos, ` +
        `and turn them into a website for your business at bridalteam.com/biz:`,
    ],
    [
      `Pick a ready-made theme, or connect your own Claude or ChatGPT account and have it design the site for you.`,
      `Claiming is free and includes a year of our Pro plan, with no card needed. The website is part of Pro, so after ` +
        `that year it's $${TIERS.pro.priceMonthly} a month if you want to keep it online. Your Bridal Team page stays free either way.`,
      `Already have a website? Claim your page and add the link so couples can find it.`,
      `If it's not for you, no problem. Use the link at the bottom and you won't hear from us again.`,
    ],
  );
}

/** The final note for the same vendors, in place of finalEmail. Still the last email they get. */
export function websiteFinalEmail(v: VendorForEmail, l: EmailLinks, s: EmailSettings): RenderedEmail {
  return websiteEmail(
    v,
    l,
    s,
    `Last note: a free website for ${v.businessName}`,
    [
      `One last note about your free page on Bridal Team. If you don't have a website, your page can give you one.`,
      `Claim it, add a few photos, pick a theme, and you'll have a website for your business at bridalteam.com/biz:`,
    ],
    [
      `It's free for the first year, with no card needed. After that, keeping the website online is ` +
        `$${TIERS.pro.priceMonthly} a month. Your Bridal Team page stays free either way.`,
      `Either way, this is the last email you'll get from us about it. Thanks for reading.`,
    ],
  );
}
