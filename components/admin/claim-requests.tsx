"use client";

import { useCallback, useEffect, useState } from "react";
import { useAdmin } from "@/components/admin/admin-shell";
import { Badge, Card, CardTitle, Empty, Notice, btn, type BadgeTone } from "@/components/admin/ui";
import { websiteDomain, type ReviewReason } from "@/lib/work-email";

type Status = "pending" | "link_sent" | "approved" | "declined" | "claimed" | "reversed";
type ClaimRequest = {
  id: string;
  org_id: string;
  name: string;
  email: string;
  note: string | null;
  status: Status;
  review_reason: string | null;
  auto: boolean;
  /** The listing as it was when they asked: what to check them against. */
  listing_before: { business_name?: string | null; city?: string | null; website?: string | null; phone?: string | null } | null;
  created_at: string;
};

const WHY: Record<ReviewReason, string> = {
  free_email: "They used a personal address (like Gmail), which doesn't show they're with the business.",
  no_website: "The listing has no website to compare their address with.",
  shared_site: "The listing's website is on a shared site like Facebook or Wix.",
  chain: "The website belongs to a chain, school or public body, so many people have addresses there.",
  domain_mismatch: "Their address isn't at the listing's website.",
  multiple_listings: "Several listings use this website, so check they mean this one.",
  has_contact_email: "The listing already has a different contact address on file.",
  reversed_before: "A claim on this listing was undone before. Check carefully.",
  already_sent: "A claim link for this listing already went out in the last day.",
  daily_cap: "Their address matches, but the site had reached its daily limit for links.",
  send_failed: "Their address matches, but the email couldn't be sent.",
};

const LABEL: Record<Status, { text: string; tone: BadgeTone }> = {
  pending: { text: "To review", tone: "amber" },
  link_sent: { text: "Link sent automatically", tone: "blue" },
  approved: { text: "Approved, link sent", tone: "blue" },
  declined: { text: "Declined", tone: "grey" },
  claimed: { text: "Claimed", tone: "green" },
  reversed: { text: "Undone", tone: "red" },
};

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

export default function ClaimRequests() {
  const { expired } = useAdmin();
  const [data, setData] = useState<{ pending: ClaimRequest[]; recent: ClaimRequest[] } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/claim-requests", { cache: "no-store" });
      if (res.status === 401) return expired();
      const body = await res.json();
      if (res.ok) setData(body);
      else setMsg({ tone: "error", text: body.error ?? "Couldn't load claim requests." });
    } catch {
      setMsg({ tone: "error", text: "Couldn't load claim requests." });
    }
  }, [expired]);

  useEffect(() => {
    void load();
    // Once, when the page opens; act() reloads after each change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function act(r: ClaimRequest, action: "approve" | "decline" | "undo") {
    const business = r.listing_before?.business_name ?? "this listing";
    if (action === "undo" && !window.confirm(`Take ${business} back from ${r.email}? They lose access and the original details are restored.`)) return;
    setBusy(r.id);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/claim-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: r.id, action }),
      });
      if (res.status === 401) return expired();
      const body = await res.json();
      if (!res.ok) setMsg({ tone: "error", text: body.error ?? "That didn't work." });
      else {
        setMsg({
          tone: "success",
          text: {
            approve: `Approved. The claim link for ${business} was emailed to ${r.email}.`,
            decline: `Declined. Nobody was emailed.`,
            undo: `Undone. Check ${business}'s page for photos or a website they added.`,
          }[action],
        });
      }
      await load();
    } catch {
      setMsg({ tone: "error", text: "That didn't work. Check your connection and try again." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <Card className="space-y-4">
        <CardTitle count={data?.pending.length}>Requests to review</CardTitle>
        {!data && !msg && <p className="text-sm text-ink-soft/70">Loading…</p>}
        {data?.pending.length === 0 && <Empty>Nothing to review.</Empty>}
        <ul className="space-y-3">
          {data?.pending.map((r) => {
            const l = r.listing_before;
            const site = websiteDomain(l?.website);
            return (
              <li key={r.id} className="rounded-2xl border border-stone-2 bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="min-w-0 font-display text-lg font-medium text-ink">
                    <a href={`/v/${r.org_id}`} target="_blank" rel="noreferrer" className="hover:underline">
                      {l?.business_name ?? "Listing"}
                    </a>
                    {l?.city && <span className="ml-2 font-sans text-sm font-normal text-ink-soft/70">{l.city}</span>}
                  </h3>
                  <span className="text-xs text-ink-soft/70">{day(r.created_at)}</span>
                </div>
                <p className="mt-2 break-words text-sm text-ink">
                  <strong>{r.name}</strong>, {r.email}
                </p>
                {r.note && <p className="mt-1 whitespace-pre-line break-words text-sm text-ink-soft/80">&ldquo;{r.note}&rdquo;</p>}
                <p className="mt-3 text-sm text-ink-soft/80">{WHY[r.review_reason as ReviewReason] ?? "This one needs a person to check it."}</p>
                <p className="mt-1 text-sm text-ink-soft/80">
                  Check with the listing&rsquo;s own details: <strong className="text-ink">{l?.phone || "no phone"}</strong>
                  {" · "}
                  {site ? (
                    <a href={`https://${site}`} target="_blank" rel="noreferrer" className="font-medium text-brand-text hover:underline">
                      {site}
                    </a>
                  ) : (
                    "no website"
                  )}
                </p>
                <div className="mt-4 flex flex-wrap gap-2 border-t border-stone-2/70 pt-4">
                  <button type="button" disabled={busy !== null} onClick={() => act(r, "approve")} className={btn.primary}>
                    {busy === r.id ? "…" : "Approve and send link"}
                  </button>
                  <button type="button" disabled={busy !== null} onClick={() => act(r, "decline")} className={btn.secondary}>
                    Decline
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </Card>

      {data && data.recent.length > 0 && (
        <Card className="space-y-4">
          <CardTitle>Recent claims by work email</CardTitle>
          <ul className="divide-y divide-stone-2/70">
            {data.recent.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
                <div className="min-w-0">
                  <a href={`/v/${r.org_id}`} target="_blank" rel="noreferrer" className="font-medium text-ink hover:underline">
                    {r.listing_before?.business_name ?? "Listing"}
                  </a>
                  <p className="break-words text-xs text-ink-soft/70">
                    {r.name}, {r.email} · {day(r.created_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={LABEL[r.status].tone}>
                    {LABEL[r.status].text}
                    {r.status === "claimed" && r.auto && " automatically"}
                  </Badge>
                  {r.status === "claimed" && (
                    <button type="button" disabled={busy !== null} onClick={() => act(r, "undo")} className={btn.dangerQuiet}>
                      Undo
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
