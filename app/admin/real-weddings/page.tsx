"use client";

import { useCallback, useEffect, useState } from "react";
import { useAdmin } from "@/components/admin/admin-shell";
import { Badge, Card, CardTitle, Empty, Field, Notice, PageHeader, btn, field } from "@/components/admin/ui";
import { formatWeddingDate } from "@/lib/real-weddings";
import type { AdminSubmission } from "@/app/api/admin/real-weddings/route";

/**
 * Stories couples send in from /real-weddings/share. Nothing a couple sends is
 * public until it is accepted here: accepting copies the story and its photos
 * into Real Weddings, as a draft or straight to published. Delete removes a
 * submission and anything made from it, which is also how a take-down request
 * is handled.
 */

type Draft = { slug: string; title: string; summary: string; story: string };

function SubmissionCard({ s, onDone }: { s: AdminSubmission; onDone: (msg: string) => void }) {
  const { expired } = useAdmin();
  const [draft, setDraft] = useState<Draft>({ slug: s.suggested_slug, title: s.suggested_title, summary: "", story: s.story });
  const [reason, setReason] = useState("");
  const [declining, setDeclining] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function act(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/real-weddings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: s.id, ...body }),
      });
      if (res.status === 401) return expired();
      const out = await res.json();
      if (!res.ok) return setError(out.error ?? "That didn't work.");
      const mail = out.emailed ? " The couple has been emailed." : "";
      if (out.action === "delete") {
        onDone(
          `Deleted ${s.couple_names}` +
            (out.slug ? `, including ${out.was_published ? "the published story at" : "the draft at"} /real-weddings/${out.slug}` : "") +
            " and its photos.",
        );
      } else if (out.action === "decline") onDone(`Declined ${s.couple_names}.${mail}`);
      else if (out.action === "publish" || out.published) onDone(`Published /real-weddings/${out.slug}.${mail}`);
      else onDone(`Saved ${s.couple_names} as a draft at /real-weddings/${out.slug}. Publish it when it's ready.`);
    } catch {
      setError("That didn't work.");
    } finally {
      setBusy(false);
    }
  }

  const pending = s.status === "pending";

  return (
    <Card className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle>{s.couple_names}</CardTitle>
          <p className="mt-1 text-sm text-ink-soft/75">
            {formatWeddingDate(s.wedding_date)} · {s.city}
            {s.venue ? ` · ${s.venue}` : ""} · sent {new Date(s.created_at).toLocaleDateString()} by{" "}
            <a href={`mailto:${s.contact_email}`} className="text-brand-text">{s.contact_email}</a>
          </p>
        </div>
        {s.status === "pending" && <Badge tone="amber" dot>Waiting</Badge>}
        {s.status === "declined" && <Badge tone="grey">Declined</Badge>}
        {s.status === "accepted" && (
          <Badge tone={s.real_wedding?.status === "published" ? "green" : "blue"}>
            {s.real_wedding?.status === "published" ? "Published" : "Draft"}
          </Badge>
        )}
      </div>

      {s.photos.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {s.photos.map((p, i) =>
            p.signed_url ? (
              <a key={p.path} href={p.signed_url} target="_blank" rel="noreferrer" title={p.alt}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.signed_url} alt={p.alt} className={`aspect-square w-full rounded-lg object-cover ${i === 0 ? "ring-2 ring-brand" : ""}`} />
              </a>
            ) : (
              <div key={p.path} className="aspect-square rounded-lg bg-stone-4" title="Photo missing from storage" />
            ),
          )}
        </div>
      )}

      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div><dt className="inline font-semibold">Photographer: </dt><dd className="inline">{s.photographer}</dd></div>
        {s.video_url && <div><dt className="inline font-semibold">Video: </dt><dd className="inline"><a className="text-brand-text" href={s.video_url} target="_blank" rel="noreferrer">{s.video_url}</a></dd></div>}
        {s.vendors.length > 0 && (
          <div className="sm:col-span-2">
            <dt className="inline font-semibold">Vendors: </dt>
            <dd className="inline">{s.vendors.map((v) => `${v.role}: ${v.name}${v.url ? ` (${v.url})` : ""}`).join(" · ")}</dd>
          </div>
        )}
      </dl>

      {pending ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Title">
              <input className={field} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} maxLength={120} disabled={busy} />
            </Field>
            <Field label="Web address" hint="/real-weddings/…">
              <input className={field} value={draft.slug} onChange={(e) => setDraft({ ...draft, slug: e.target.value })} maxLength={80} disabled={busy} />
            </Field>
            <Field label="Summary" hint="one line for the list and search results" className="sm:col-span-2">
              <input className={field} value={draft.summary} onChange={(e) => setDraft({ ...draft, summary: e.target.value })} maxLength={300} disabled={busy} />
            </Field>
            <Field label="Story" hint="edit lightly: spelling, length" className="sm:col-span-2">
              <textarea className={`${field} min-h-64`} value={draft.story} onChange={(e) => setDraft({ ...draft, story: e.target.value })} disabled={busy} />
            </Field>
          </div>

          {!declining ? (
            <div className="flex flex-wrap gap-3">
              <button className={btn.primary} disabled={busy} onClick={() => act({ action: "accept", ...draft, publish: true })}>
                Accept and publish
              </button>
              <button className={btn.secondary} disabled={busy} onClick={() => act({ action: "accept", ...draft, publish: false })}>
                Accept as draft
              </button>
              <button className={btn.dangerQuiet} disabled={busy} onClick={() => setDeclining(true)}>
                Decline…
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <Field label="Reason" hint="the couple sees this in their email and on the share page">
                <textarea className={field} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={600} disabled={busy} placeholder="We can only feature weddings with professional photos credited to the photographer." />
              </Field>
              <div className="flex gap-3">
                <button className={btn.danger} disabled={busy || !reason.trim()} onClick={() => act({ action: "decline", reason })}>Decline and email them</button>
                <button className={btn.quiet} disabled={busy} onClick={() => setDeclining(false)}>Cancel</button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3 text-sm text-ink-soft/75">
          {s.review_note && <p>Reason given: {s.review_note}</p>}
          {s.real_wedding?.status === "published" && (
            <a className="text-brand-text" href={`/real-weddings/${s.real_wedding.slug}`} target="_blank" rel="noreferrer">
              /real-weddings/{s.real_wedding.slug}
            </a>
          )}
          {s.real_wedding?.status === "draft" && <span>Draft at /real-weddings/{s.real_wedding.slug} (not public yet)</span>}
          {s.real_wedding?.status === "draft" && (
            <button className={btn.small} disabled={busy} onClick={() => act({ action: "publish" })}>Publish</button>
          )}
          {s.reviewed_by && <span>Reviewed by {s.reviewed_by}</span>}
        </div>
      )}

      {error && <Notice tone="error">{error}</Notice>}

      <div className="border-t border-stone-2 pt-4">
        {!confirmDelete ? (
          <button className={btn.dangerQuiet} disabled={busy} onClick={() => setConfirmDelete(true)}>
            Delete…
          </button>
        ) : (
          <div className="space-y-3">
            <Notice tone="warning">
              {s.real_wedding?.status === "published"
                ? `This takes the published story at /real-weddings/${s.real_wedding.slug} off the site and deletes it, the submission and every photo. It can't be undone.`
                : s.real_wedding
                  ? "This deletes the submission, its draft story and every photo. It can't be undone."
                  : "This deletes the submission and its photos. It can't be undone."}{" "}
              The couple isn&apos;t emailed.
            </Notice>
            <div className="flex gap-3">
              <button className={btn.danger} disabled={busy} onClick={() => act({ action: "delete" })}>
                {busy ? "Deleting…" : "Delete for good"}
              </button>
              <button className={btn.quiet} disabled={busy} onClick={() => setConfirmDelete(false)}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

export default function AdminRealWeddingsPage() {
  const { expired } = useAdmin();
  const [items, setItems] = useState<AdminSubmission[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/admin/real-weddings");
      if (res.status === 401) return expired();
      const body = await res.json();
      if (!res.ok) setError(body.error ?? "Couldn't load submissions.");
      else setItems(body.submissions);
    } catch {
      setError("Couldn't load submissions.");
    }
  }, [expired]);

  useEffect(() => {
    load();
  }, [load]);

  const pending = items?.filter((s) => s.status === "pending") ?? [];
  const reviewed = items?.filter((s) => s.status !== "pending") ?? [];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Couples"
        title="Real Weddings"
        subtitle="Stories couples send in from /real-weddings/share. Nothing is public until you accept it. The couple ticked boxes for their own consent, their photographer's and everyone shown."
      />

      {flash && <Notice tone="success">{flash}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      {items === null && !error && <p className="text-sm text-ink-soft/70">Loading…</p>}

      {items && (
        <section className="space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-soft">Waiting for review ({pending.length})</h2>
          {pending.length === 0 ? (
            <Empty>No stories waiting. New ones are also emailed to the review inbox.</Empty>
          ) : (
            pending.map((s) => (
              <SubmissionCard key={s.id} s={s} onDone={(m) => { setFlash(m); load(); }} />
            ))
          )}
        </section>
      )}

      {reviewed.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-soft">Recently reviewed</h2>
          {reviewed.map((s) => (
            <SubmissionCard key={s.id} s={s} onDone={(m) => { setFlash(m); load(); }} />
          ))}
        </section>
      )}
    </div>
  );
}
