"use client";

import { useCallback, useEffect, useState } from "react";
import { useAdmin } from "@/components/admin/admin-shell";
import { Badge, Card, Empty, Icon, Kpi, Notice, PageHeader, PillSelect, btn, table } from "@/components/admin/ui";
import { count, duration, pageLabel, pct, shortDay } from "@/lib/analytics-format";
import type { HomeStats } from "@/lib/home-stats";
import { CLICKS_SINCE_LABEL, type ClickRow } from "@/lib/click-stats";
import { growthAdvice, INDUSTRY_NOTES, type Advice, type GrowthSignals } from "@/lib/growth-advice";
import { plainSummary } from "@/lib/plain-summary";
import type { WeekRow, WeeklyReport } from "@/lib/weekly-report";
import { INVITE_ROLE_LABELS } from "@/lib/invite-roles";
import type { MarketplaceStats } from "@/lib/marketplace-stats";
import { excludeAdminBrowserByDefault, setTrackingDisabled, trackingDisabled } from "@/lib/events";

/**
 * Website analytics: visits, page views, time on site, where people land, where
 * they go next, where they leave, where they came from, and how many sign up.
 *
 * Everything is first-party (public.page_events), with no cookie and no
 * third-party script. A "visit" is one browser tab until it closes or sits
 * idle for 30 minutes; nobody is followed across visits. See
 * supabase/migrations/20261102120000_page_events_visits.sql.
 */

type Row = Record<string, string | number | null>;
type Summary = {
  range: { days: number; scope: string };
  totals: {
    page_views: number;
    visits: number;
    pages_per_visit: number;
    avg_visit_seconds: number;
    bounce_rate: number | null;
    signup_visits: number;
    visit_to_signup: number | null;
    planner_messages: number;
    visits_tracked_since: string | null;
    new_accounts: number;
    new_weddings: number;
    new_vendor_accounts: number;
  };
  daily: { day: string; views: number; visits: number; signups: number }[];
  top_pages: { path: string; views: number; share: number; visits: number; avg_seconds: number | null }[];
  entry_pages: { path: string; visits: number; share: number; bounce_rate: number; signups: number }[];
  exit_pages: { path: string; visits: number; share: number }[];
  flows: { from: string; to: string; count: number }[];
  sources: { source: string; visits: number; share: number; signups: number }[];
  vendors: { profile_views: number; website_clicks: number; top: { name: string; org_id: string; views: number; clicks: number }[] };
  marketplace?: MarketplaceStats | null;
  home?: HomeStats | null;
  weekly?: WeeklyReport | null;
  clicks?: ClickRow[] | null;
  growth?: GrowthSignals | null;
};

const RANGES: [number, string][] = [
  [1, "Today"],
  [7, "7 days"],
  [30, "30 days"],
  [90, "90 days"],
  [365, "12 months"],
];

// Analytics tables sit two to a row, so they are tighter than the kit's
// full-width table: smaller padding and a lower minimum width, still scrolling
// inside table.wrap on phones.
const th = `${table.th} whitespace-nowrap sm:px-3 sm:first:pl-0 sm:last:pr-0`;
const td = "px-4 py-2.5 align-top sm:px-3 sm:first:pl-0";
const num = "whitespace-nowrap px-4 py-2.5 text-right align-top tabular-nums sm:px-3 sm:last:pr-0";
const tight = "w-full min-w-[420px] border-collapse text-left";

export default function AdminAnalyticsPage() {
  const { expired } = useAdmin();
  const [days, setDays] = useState(30);
  const [scope, setScope] = useState<"public" | "all">("public");
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [excluded, setExcluded] = useState(false);

  // This page's effect runs before the layout's tracker, so apply the same
  // admin default here before reading it.
  useEffect(() => {
    excludeAdminBrowserByDefault();
    setExcluded(trackingDisabled());
  }, []);

  // The admin session cookie rides along on same-origin fetches; a 401 means
  // it ran out, so hand back to the shell's sign-in.
  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/analytics?days=${days}&scope=${scope}`);
      const body = await res.json().catch(() => ({}));
      if (res.status === 401) return expired();
      if (!res.ok) {
        setError(body.error ?? "Couldn't load analytics.");
        return;
      }
      setData(body as Summary);
    } catch {
      setError("Couldn't reach the server to load analytics. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, [days, scope, expired]);

  useEffect(() => {
    void load();
  }, [load]);

  const t = data?.totals;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Insights"
        title="Analytics"
        subtitle="Visits, page views, time on site, where people land, go next and leave, where they came from, and how many sign up."
        actions={
          <>
            {loading && <span className="text-xs text-ink-soft/70">Loading…</span>}
            {/* Filters: above everything they control. */}
            <PillSelect aria-label="Date range" value={days} onChange={(e) => setDays(Number(e.target.value))} className="w-36">
              {RANGES.map(([d, label]) => (
                <option key={d} value={d}>
                  {label}
                </option>
              ))}
            </PillSelect>
            <PillSelect aria-label="Pages included" value={scope} onChange={(e) => setScope(e.target.value as "public" | "all")} className="w-44">
              <option value="public">Website</option>
              <option value="all">Website + app</option>
            </PillSelect>
          </>
        }
      />

      {error && <Notice tone="error">{error}</Notice>}

      {!t && !error && <Empty>Loading analytics…</Empty>}

      {t && data && (
        <>
          <InPlainWords data={data} />

          {/* Headline numbers */}
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              <Kpi label="Visits" value={count(t.visits)} sub={`${t.pages_per_visit || 0} pages per visit`} icon="globe" />
              <Kpi label="Page views" value={count(t.page_views)} icon="sites" />
              <Kpi label="Avg. time per visit" value={duration(t.avg_visit_seconds)} icon="refresh" />
              <Kpi label="Left after one page" value={pct(t.bounce_rate)} sub="bounce rate" icon="external" />
              <Kpi label="New accounts" value={count(t.new_accounts)} sub={`${count(t.new_weddings)} weddings · ${count(t.new_vendor_accounts)} vendors`} icon="heart" />
              <Kpi label="Visits that signed up" value={count(t.signup_visits)} sub={`${pct(t.visit_to_signup)} of visits`} icon="check" />
              <Kpi label="AI planner messages" value={count(t.planner_messages)} icon="send" />
              <Kpi label="Vendor website clicks" value={count(data.vendors.website_clicks)} sub={`${count(data.vendors.profile_views)} profile views`} icon="store" />
            </div>

            <p className="max-w-3xl text-xs leading-relaxed text-ink-soft/70">
              A visit is one browser tab until it closes or sits idle for 30 minutes; someone who comes back later counts as a
              new visit. Visits and time on site are counted from{" "}
              {t.visits_tracked_since ? new Date(t.visits_tracked_since).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "the next visit"}
              ; page views go back further. {scope === "public" ? "Signed-in app pages (dashboard, wedding workspace, vendor tools) are left out." : "Includes signed-in app pages."}
            </p>
          </div>

          <WeekByWeek report={data.weekly ?? null} />

          <HomePageSteps stats={data.home ?? null} />

          <Marketplace stats={data.marketplace ?? null} />

          <DailyChart daily={data.daily} />

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <Heading title="Most visited pages" note="Share of all page views, and average time on the page." />
              <ShareTable
                rows={data.top_pages}
                cols={[
                  ["Views", (r) => count(r.views as number)],
                  ["Share", (r) => pct(r.share as number)],
                  ["Avg. time", (r) => duration(r.avg_seconds as number | null)],
                ]}
                shareKey="share"
              />
            </Card>

            <Card>
              <Heading title="Where visits start" note="The first page of each visit, how many left without a second page, and how many signed up." />
              <ShareTable
                rows={data.entry_pages}
                cols={[
                  ["Visits", (r) => count(r.visits as number)],
                  ["Left at once", (r) => pct(r.bounce_rate as number)],
                  ["Signups", (r) => count(r.signups as number)],
                ]}
                shareKey="share"
              />
            </Card>

            <Card>
              <Heading title="Where people go next" note="The most common clicks from one page to another." />
              {data.flows.length === 0 ? (
                <NothingYet />
              ) : (
                <div className={table.wrap}>
                  <table className={tight}>
                    <thead>
                      <tr className={table.headRow}>
                        <th className={th}>From</th>
                        <th className={th}>To</th>
                        <th className={`${th} text-right`}>Times</th>
                      </tr>
                    </thead>
                    <tbody className={table.body}>
                      {data.flows.map((f) => (
                        <tr key={`${f.from}>${f.to}`} className={table.row}>
                          <td className={`${td} break-all`}>{pageLabel(f.from)}</td>
                          <td className={`${td} break-all`}>
                            <span className="text-brand-text">→</span> {pageLabel(f.to)}
                          </td>
                          <td className={num}>{count(f.count)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <Card>
              <Heading title="Where visits end" note="The last page people saw before leaving." />
              <ShareTable rows={data.exit_pages} cols={[["Visits", (r) => count(r.visits as number)], ["Share", (r) => pct(r.share as number)]]} shareKey="share" />
            </Card>

            <Card>
              <Heading title="Where visitors come from" note="Campaign tag (utm_source) or the referring website; (direct) means typed in or bookmarked." />
              <ShareTable
                rows={data.sources.map((s) => ({ ...s, path: s.source }))}
                cols={[
                  ["Visits", (r) => count(r.visits as number)],
                  ["Share", (r) => pct(r.share as number)],
                  ["Signups", (r) => count(r.signups as number)],
                ]}
                shareKey="share"
                raw
              />
            </Card>

            <Card>
              <Heading title="Most viewed vendors" note="Profile views and clicks through to the vendor's own website." />
              {data.vendors.top.length === 0 ? (
                <NothingYet />
              ) : (
                <div className={table.wrap}>
                  <table className={tight}>
                    <thead>
                      <tr className={table.headRow}>
                        <th className={th}>Vendor</th>
                        <th className={`${th} text-right`}>Views</th>
                        <th className={`${th} text-right`}>Clicks</th>
                      </tr>
                    </thead>
                    <tbody className={table.body}>
                      {data.vendors.top.map((v) => (
                        <tr key={v.org_id} className={table.row}>
                          <td className={td}>
                            <a href={`/v/${v.org_id}`} target="_blank" rel="noreferrer" className="font-medium text-ink hover:text-brand-text">
                              {v.name}
                            </a>
                          </td>
                          <td className={num}>{count(v.views)}</td>
                          <td className={num}>{count(v.clicks)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
        </>
      )}

      {/* Whether this browser's own visits are counted. */}
      <div className="flex flex-col gap-3 rounded-2xl border border-dashed border-stone-2 bg-white/60 p-4 text-sm text-ink-soft/80 sm:flex-row sm:items-center sm:justify-between">
        {excluded ? (
          <>
            <p className="flex items-center gap-2">
              <Badge tone="grey" dot>
                Not counted
              </Badge>
              <span>
                This browser is <strong className="text-ink">not counted</strong>, so your own visits don&rsquo;t show up here.
              </span>
            </p>
            <button
              type="button"
              className={btn.small}
              onClick={() => {
                setTrackingDisabled(false);
                setExcluded(false);
              }}
            >
              Count this browser again
            </button>
          </>
        ) : (
          <>
            <p className="flex items-center gap-2">
              <Badge tone="green" dot>
                Counted
              </Badge>
              <span>This browser is counted.</span>
            </p>
            <button
              type="button"
              className={btn.small}
              onClick={() => {
                setTrackingDisabled(true);
                setExcluded(true);
              }}
            >
              Stop counting my visits
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function AdviceList({ items, none }: { items: Advice[]; none: string }) {
  if (items.length === 0) return <p className="mt-3 text-base text-ink-soft">{none}</p>;
  return (
    <ol className="mt-3 list-decimal space-y-4 pl-5 marker:text-ink-soft">
      {items.map((a) => (
        <li key={a.action} className="text-base leading-relaxed text-ink">
          <span className="font-medium">{a.action}</span>
          <span className="mt-1 block text-sm leading-relaxed text-ink-soft">
            Why: {a.why}
            {a.early && " Early sign."}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** The answer before the numbers: likes, losses, clicks, and what to do (lib/plain-summary.ts). */
function InPlainWords({ data }: { data: Summary }) {
  const { liked, lost } = plainSummary(data);
  const advice = data.growth ? growthAdvice(data.growth, data.top_pages) : null;
  const clicks = data.clicks;
  const box = "rounded-2xl border border-stone-2 bg-white p-5 sm:p-6";
  const title = "font-display text-xl font-medium text-ink";
  const empty = "mt-3 text-base text-ink-soft";
  const list = (rows: { page: string; text: string }[]) => (
    <ul className="mt-3 space-y-3">
      {rows.map((r) => (
        <li key={r.page} className="text-base leading-relaxed text-ink-soft">
          <span className="block font-medium text-ink">{r.page}</span>
          {r.text}
        </li>
      ))}
    </ul>
  );
  return (
    <section aria-label="What the numbers mean" className="space-y-4">
      {!advice ? (
        <Notice tone="error">Couldn&rsquo;t work out the advice. The numbers below are still right.</Notice>
      ) : advice.story.length === 0 ? (
        <div className={box}>
          <h2 className={title}>What should we do next?</h2>
          <p className={empty}>There aren&rsquo;t enough visits yet to say. Pick a longer time at the top.</p>
        </div>
      ) : (
        <>
          <div className={box}>
            <h2 className="font-display text-2xl font-medium text-ink sm:text-3xl">{advice.story[0]}</h2>
            <p className="mt-2 max-w-3xl text-base leading-relaxed text-ink-soft">{advice.story.slice(1).join(" ")}</p>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className={box}>
              <h2 className={title}>Do this next</h2>
              <AdviceList items={advice.start} none="Nothing stands out yet. Pick a longer time at the top." />
            </div>
            <div className={box}>
              <h2 className={title}>Stop doing this</h2>
              <AdviceList items={advice.stop} none="Nothing to stop right now." />
            </div>
          </div>
        </>
      )}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className={box}>
          <h2 className={title}>What do people like?</h2>
          {liked.length ? list(liked) : <p className={empty}>No page has held people for 20 seconds yet.</p>}
        </div>
        <div className={box}>
          <h2 className={title}>Where do we lose them?</h2>
          {lost.length ? list(lost) : <p className={empty}>No page stands out yet.</p>}
        </div>
        <div className={box}>
          <h2 className={title}>What do they click?</h2>
          {!clicks ? (
            <p className={empty}>The clicks couldn&rsquo;t be loaded.</p>
          ) : clicks.length === 0 ? (
            <p className={empty}>No clicks yet. Counting started {CLICKS_SINCE_LABEL}.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {clicks.map((c) => (
                <li key={c.label} className="flex justify-between gap-4 text-base text-ink">
                  <span className="min-w-0 break-words">{c.label}</span>
                  <span className="shrink-0 tabular-nums text-ink-soft">{count(c.visits)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className={box}>
        <h2 className={title}>What people in weddings are asking for</h2>
        <p className="mt-1 text-sm text-ink-soft">From outside studies, not our numbers. Try one at a time.</p>
        <ul className="mt-3 grid gap-4 lg:grid-cols-3">
          {INDUSTRY_NOTES.map((n) => (
            <li key={n.idea} className="text-base leading-relaxed text-ink-soft">
              <span className="block font-medium text-ink">{n.idea}</span>
              {n.fact}{" "}
              <a href={n.url} target="_blank" rel="noopener noreferrer" className="text-sm text-brand-text underline">
                {n.source}
              </a>
            </li>
          ))}
        </ul>
      </div>
      <p className="max-w-3xl text-sm leading-relaxed text-ink-soft">
        Based on {count(data.totals.visits)} visits. &ldquo;Early sign&rdquo; means fewer than 100 visits are behind it, so try it and check again. Visits before December 30, 2026 saw
        the old home page, and some visits may be our own.
      </p>
    </section>
  );
}

type WeekCols = readonly (readonly [label: string, key: Exclude<keyof WeekRow, "week">])[];

const VISIT_COLS: WeekCols = [
  ["All visits", "visits"],
  ["Home page", "home_visits"],
  ["Picked a date", "picked"],
  ["Tapped save", "saved"],
  ["Used guest slider", "guest_cost"],
];
const COUPLE_COLS: WeekCols = [
  ["New couples", "couples"],
  ["Invited someone", "couples_inviting"],
  ["Came back", "came_back"],
  ["Invites sent", "invites_sent"],
  ["Invites joined", "invites_joined"],
];
/** The home page counts began partway through this week, so earlier weeks show a dash, not a zero. */
const FIRST_COUNTED_WEEK = "2026-12-28";
const COUNTED_LATER = new Set<string>(["home_visits", "picked", "saved", "guest_cost"]);

function WeekTable({ weeks, cols }: { weeks: WeekRow[]; cols: WeekCols }) {
  return (
    <div className={table.wrap}>
      <table className="w-full min-w-[620px] border-collapse text-left">
        <thead>
          <tr className={table.headRow}>
            <th className={th}>Week of</th>
            {cols.map(([label]) => (
              <th key={label} className={`${th} text-right`}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className={table.body}>
          {weeks.map((w) => (
            <tr key={w.week} className={table.row}>
              <td className={`${td} whitespace-nowrap`}>{shortDay(w.week)}</td>
              {cols.map(([label, key]) => (
                <td key={label} className={num}>
                  {COUNTED_LATER.has(key) && w.week < FIRST_COUNTED_WEEK ? "–" : count(w[key])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The trend, one row a week, newest first (public.weekly_report). */
function WeekByWeek({ report }: { report: WeeklyReport | null }) {
  if (!report) return <Notice tone="error">Couldn&rsquo;t load the week by week numbers.</Notice>;
  const roleName = (role: string) => INVITE_ROLE_LABELS.find(([value]) => value === role)?.[1] ?? role;
  return (
    <Card>
      <Heading
        title="Week by week"
        note="Weeks run Monday to Sunday, newest first, and the top week isn't finished yet. A visit counts once, however many times someone taps. A dash means the count hadn't started. Invited someone and Came back are about the couples who joined that week. Came back means they used the site a day or more after setting up."
      />
      <WeekTable weeks={report.weeks} cols={VISIT_COLS} />

      <h3 className="mt-6 font-display text-base font-medium text-ink">Couples and invites</h3>
      <WeekTable weeks={report.weeks} cols={COUPLE_COLS} />

      <h3 className="mt-6 font-display text-base font-medium text-ink">Which sources send people who pick a date</h3>
      {report.sources.length === 0 ? (
        <NothingYet />
      ) : (
        <div className={`${table.wrap} mt-2`}>
          <table className={tight}>
            <thead>
              <tr className={table.headRow}>
                <th className={th}>Source</th>
                <th className={`${th} text-right`}>Visits</th>
                <th className={`${th} text-right`}>Picked a date</th>
                <th className={`${th} text-right`}>Signups</th>
              </tr>
            </thead>
            <tbody className={table.body}>
              {report.sources.map((s) => (
                <tr key={s.source} className={table.row}>
                  <td className={`${td} break-all`}>{s.source}</td>
                  <td className={num}>{count(s.visits)}</td>
                  <td className={num}>{count(s.picked)}</td>
                  <td className={num}>{count(s.signups)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {report.joined_roles.length > 0 && (
        <p className="mt-4 text-sm text-ink-soft">
          Who joined from an invite: {report.joined_roles.map((r) => `${roleName(r.role)} (${r.count})`).join(", ")}
        </p>
      )}
    </Card>
  );
}

/** What people do on the homepage (lib/home-stats.ts). */
function HomePageSteps({ stats }: { stats: HomeStats | null }) {
  if (!stats) return <Notice tone="error">Couldn&rsquo;t load the home page numbers.</Notice>;
  const share = (n: number, of: number) => (of > 0 ? `${Math.round((n / of) * 100)}%` : "0%");
  const sawTimeline = stats.picked + stats.guessed;
  return (
    <Card>
      <Heading title="Home page" note="What people do on the home page. Counted once per visit, starting December 30, 2026." />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <Kpi label="Visited the home page" value={count(stats.visits)} icon="globe" />
        <Kpi
          label="Picked a date"
          value={count(stats.picked)}
          sub={`${share(stats.picked, stats.visits)} of visits · ${count(stats.guessed)} more looked without a date`}
          icon="heart"
        />
        <Kpi
          label="Tapped Save your timeline"
          value={count(stats.saved)}
          sub={`${share(stats.saved, sawTimeline)} of people who saw a timeline`}
          icon="check"
        />
      </div>
    </Card>
  );
}

/** Couples reaching vendors, and vendors claiming pages (lib/marketplace-stats.ts). */
function Marketplace({ stats }: { stats: MarketplaceStats | null }) {
  if (!stats) return <Notice tone="error">Couldn&rsquo;t load the couples and vendors numbers.</Notice>;
  const { phone, email, website } = stats.contacts;
  return (
    <Card>
      <Heading
        title="Couples and vendors"
        note="Are couples reaching vendors, and are vendors claiming their pages? Contact clicks, opened claim forms and empty searches are counted from the day this section was added."
      />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <Kpi label="Contact clicks" value={count(phone + email + website)} sub={`${count(phone)} phone · ${count(email)} email · ${count(website)} website`} icon="heart" />
        <Kpi label="Inquiries sent" value={count(stats.inquiries)} icon="send" />
        <Kpi label="Searches with no results" value={count(stats.emptySearchTotal)} icon="external" />
        <Kpi label="Claim forms opened" value={count(stats.claimsOpened)} icon="store" />
        <Kpi label="Claim links sent" value={count(stats.claimLinksSent)} sub="asked for on the site" icon="send" />
        <Kpi label="Claims finished" value={count(stats.claimsFinished)} icon="check" />
      </div>
      {stats.emptySearches.length > 0 && (
        <p className="mt-4 text-sm text-ink-soft">
          Most often searched and not found: {stats.emptySearches.map((s) => `${s.query} (${s.count})`).join(", ")}
        </p>
      )}
    </Card>
  );
}

function Heading({ title, note }: { title: string; note: string }) {
  return (
    <div className="mb-4">
      <h2 className="font-display text-lg font-medium text-ink">{title}</h2>
      <p className="mt-0.5 text-xs leading-relaxed text-ink-soft/70">{note}</p>
    </div>
  );
}

const NothingYet = () => <Empty>Nothing yet for this period.</Empty>;

/** A table whose first column carries a thin bar showing each row's share. */
function ShareTable({
  rows,
  cols,
  shareKey,
  raw = false,
}: {
  rows: Row[];
  cols: [string, (r: Row) => string][];
  shareKey: string;
  raw?: boolean;
}) {
  if (rows.length === 0) return <NothingYet />;
  const max = Math.max(...rows.map((r) => Number(r[shareKey]) || 0), 0.0001);
  return (
    <div className={table.wrap}>
    <table className={tight}>
      <thead>
        <tr className={table.headRow}>
          <th className={th}>{raw ? "Source" : "Page"}</th>
          {cols.map(([label]) => (
            <th key={label} className={`${th} text-right`}>
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className={table.body}>
        {rows.map((r, i) => (
          <tr key={`${r.path}-${i}`} className={table.row}>
            <td className={td}>
              <div className="break-all">{raw ? String(r.path) : pageLabel(r.path as string)}</div>
              <div className="mt-1.5 h-1.5 rounded-full bg-stone-4" aria-hidden>
                <div className="h-1.5 rounded-full bg-gradient-to-r from-brand-btn to-brand-btn-dark" style={{ width: `${((Number(r[shareKey]) || 0) / max) * 100}%` }} />
              </div>
            </td>
            {cols.map(([label, fmt]) => (
              <td key={label} className={num}>
                {fmt(r)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}

/** Visits per day: one series, so no legend; hover (or focus) a day for its numbers. */
function DailyChart({ daily }: { daily: Summary["daily"] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  if (daily.length === 0) return null;
  const max = Math.max(...daily.map((d) => d.visits), 1);
  const active = hover !== null ? daily[hover] : null;
  const labelEvery = Math.max(1, Math.ceil(daily.length / 8));

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-medium text-ink">Visits per day</h2>
          <p className="mt-0.5 text-xs text-ink-soft/70">
            {active
              ? `${shortDay(active.day)}: ${count(active.visits)} visits · ${count(active.views)} page views · ${count(active.signups)} new accounts`
              : "Hover a day for its visits, page views and new accounts."}
          </p>
        </div>
        <button type="button" onClick={() => setAsTable((v) => !v)} className={btn.small}>
          <Icon name={asTable ? "chart" : "menu"} className="size-3.5" />
          {asTable ? "Show chart" : "Show as table"}
        </button>
      </div>

      {asTable ? (
        <div className={`${table.wrap} mt-4 max-h-80 overflow-y-auto`}>
          <table className={tight}>
            <thead>
              <tr className={table.headRow}>
                <th className={th}>Day</th>
                <th className={`${th} text-right`}>Visits</th>
                <th className={`${th} text-right`}>Page views</th>
                <th className={`${th} text-right`}>New accounts</th>
              </tr>
            </thead>
            <tbody className={table.body}>
              {daily.map((d) => (
                <tr key={d.day} className={table.row}>
                  <td className={td}>{shortDay(d.day)}</td>
                  <td className={num}>{count(d.visits)}</td>
                  <td className={num}>{count(d.views)}</td>
                  <td className={num}>{count(d.signups)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-6">
          <div className="relative flex h-44 items-end gap-[2px] border-b border-stone-2" onMouseLeave={() => setHover(null)}>
            <span className="pointer-events-none absolute -top-1 left-0 text-[10px] tabular-nums text-ink-soft/70">{count(max)}</span>
            {daily.map((d, i) => (
              <button
                key={d.day}
                type="button"
                aria-label={`${shortDay(d.day)}: ${d.visits} visits`}
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                className="flex h-full min-w-0 flex-1 items-end justify-center"
              >
                <span
                  className={`block w-full max-w-[24px] rounded-t-[4px] transition-colors ${hover === i ? "bg-brand-dark" : "bg-brand/80"}`}
                  style={{ height: d.visits ? `${Math.max(2, (d.visits / max) * 100)}%` : "0" }}
                />
              </button>
            ))}
          </div>
          <div className="mt-1 flex gap-[2px]">
            {daily.map((d, i) => (
              <span key={d.day} className="min-w-0 flex-1 text-center text-[10px] text-ink-soft/70">
                {i % labelEvery === 0 ? shortDay(d.day) : ""}
              </span>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
