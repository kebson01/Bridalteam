"use client";

import { useState, type ReactNode } from "react";
import { useAdmin } from "@/components/admin/admin-shell";
import { Badge, Notice, btn, table } from "@/components/admin/ui";
import type { GrowthSignals } from "@/lib/growth-advice";
import { GOAL, isLate, planProgress, proof, SCORECARD, stopList, TOOL_LIVE, type PlanStep, type StepRecord } from "@/lib/growth-plan";

const box = "rounded-2xl border border-stone-2 bg-white p-5 sm:p-6";
const heading = "font-display text-xl font-medium text-ink";
const body = "text-base leading-relaxed text-ink-soft";

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <p className={`mt-1 ${body}`}>
      <span className="font-medium text-ink">{label}:</span> {children}
    </p>
  );
}

/** The top of /admin/analytics: goal, next steps, scorecard, what to stop, proof (lib/growth-plan.ts). */
export function GrowthPlan({ initial, growth }: { initial: StepRecord[] | null; growth: GrowthSignals | null }) {
  const { expired } = useAdmin();
  const [records, setRecords] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const save = async (id: string, done: boolean, note: string) => {
    setBusy(id);
    setError(null);
    try {
      const res = await fetch("/api/admin/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, done, note }),
      });
      if (res.status === 401) return expired();
      const data = await res.json().catch(() => ({}));
      if (res.ok) setRecords(data.steps);
      else setError(data.error ?? "Couldn't save that. Try again.");
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  };

  const { finished, now, later } = planProgress(records ?? []);
  const noteFor = (id: string) => records?.find((r) => r.step_id === id)?.note ?? "";
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const stops = growth ? stopList(growth) : [];

  return (
    <section aria-label="Our plan" className="space-y-4">
      <div className={box}>
        <h2 className={heading}>Our goal</h2>
        <p className="mt-2 font-display text-2xl font-medium text-ink sm:text-3xl">
          {GOAL.target} couples save a budget plan by {GOAL.by}.
        </p>
        <p className={`mt-2 ${body}`}>
          Today: {SCORECARD[0].now} of {GOAL.target}. {!TOOL_LIVE && "Status: Not started. The tool isn’t built yet."}
        </p>
      </div>

      <div className={box}>
        <h2 className={heading}>How we win</h2>
        <p className={`mt-2 ${body}`}>
          We help newly engaged South Florida couples with a tight budget answer one question:{" "}
          <span className="font-medium text-ink">&ldquo;What can we afford?&rdquo;</span>
        </p>
        <Line label="Why">Couples can use it before any vendor joins.</Line>
      </div>

      <div className={box}>
        <h2 className={heading}>Do this now</h2>
        {error && (
          <div className="mt-3">
            <Notice tone="error">{error}</Notice>
          </div>
        )}
        {!records ? (
          <p className={`mt-2 ${body}`}>Couldn&rsquo;t load which steps are finished. Refresh the page to try again.</p>
        ) : now.length === 0 ? (
          <p className={`mt-2 ${body}`}>Every step is finished. Choose the next goal.</p>
        ) : (
          <div className="mt-4 grid gap-6 lg:grid-cols-2">
            {now.map((s) => (
              <Step key={s.id} step={s} late={isLate(s, today)} savedNote={noteFor(s.id)} busy={busy !== null} save={save} />
            ))}
          </div>
        )}
        {finished.length > 0 && (
          <div className="mt-6 border-t border-stone-2 pt-4">
            <h3 className="text-base font-medium text-ink">Finished</h3>
            <ul className="mt-2 space-y-3">
              {finished.map((s) => (
                <li key={s.id} className={body}>
                  {s.what}{" "}
                  <button type="button" disabled={busy !== null} className="text-sm text-brand-text underline disabled:opacity-50" onClick={() => void save(s.id, false, noteFor(s.id))}>
                    Not finished
                  </button>
                  {noteFor(s.id) && <span className="block whitespace-pre-wrap break-words text-sm">What we learned: {noteFor(s.id)}</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className={box}>
        <h2 className={heading}>Are we on track?</h2>
        <table className="mt-3 w-full border-collapse text-left text-base">
          <thead>
            <tr className={table.headRow}>
              <th className="py-2 pr-3">What we count</th>
              <th className="px-3 py-2 text-right">Today</th>
              <th className="py-2 pl-3 text-right">{GOAL.by}</th>
            </tr>
          </thead>
          <tbody className={table.body}>
            {SCORECARD.map((r) => (
              <tr key={r.label}>
                <td className="py-2.5 pr-3 text-ink">{r.label}</td>
                <td className="px-3 py-2.5 text-right tabular-nums text-ink">{r.now}</td>
                <td className="py-2.5 pl-3 text-right tabular-nums text-ink-soft">{r.target}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!TOOL_LIVE && <p className="mt-3 text-sm text-ink-soft">These stay at 0 until couples can use the tool. The {GOAL.by} numbers are our targets, not predictions.</p>}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className={box}>
          <h2 className={heading}>Stop doing this</h2>
          {!growth ? (
            <p className={`mt-2 ${body}`}>The numbers for this couldn&rsquo;t be loaded.</p>
          ) : stops.length === 0 ? (
            <p className={`mt-2 ${body}`}>Nothing to stop right now.</p>
          ) : (
            <ul className="mt-3 space-y-5">
              {stops.map((s) => (
                <li key={s.action}>
                  <p className="text-base font-medium text-ink">{s.action}</p>
                  <Line label="Why">{s.why}</Line>
                  <Line label="Instead">{s.instead}</Line>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className={box}>
          <h2 className={heading}>What comes next</h2>
          {records && later.length === 0 ? (
            <p className={`mt-2 ${body}`}>Nothing after this.</p>
          ) : (
            <ul className="mt-3 space-y-5">
              {later.map((s) => (
                <li key={s.id}>
                  <p className="text-base font-medium text-ink">
                    {s.when}: {s.what}
                  </p>
                  <Line label="So what">{s.soWhat}</Line>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className={box}>
          <h2 className={heading}>When we change the plan</h2>
          <p className={`mt-2 ${body}`}>If 200 visits finish the tool and fewer than 20 couples save, we fix the tool before we bring in more people.</p>
        </div>
        <div className={box}>
          <h2 className={heading}>The proof</h2>
          {growth ? (
            <>
              <p className={`mt-2 ${body}`}>Last {growth.days} days:</p>
              {proof(growth).map((line) => (
                <p key={line} className={body}>
                  {line}
                </p>
              ))}
            </>
          ) : (
            <p className={`mt-2 ${body}`}>The numbers couldn&rsquo;t be loaded.</p>
          )}
        </div>
      </div>
    </section>
  );
}

function Step({
  step,
  late,
  savedNote,
  busy,
  save,
}: {
  step: PlanStep;
  late: boolean;
  savedNote: string;
  busy: boolean;
  save: (id: string, done: boolean, note: string) => Promise<void>;
}) {
  const [note, setNote] = useState(savedNote);
  return (
    <div>
      <p className="text-base font-medium text-ink">
        {step.who ? `${step.who}: ${step.what}` : step.what}
      </p>
      <p className={`mt-1 flex items-center gap-2 ${body}`}>
        {step.when}
        {late && <Badge tone="red">Late</Badge>}
      </p>
      <Line label="Why">{step.why}</Line>
      <Line label="So what">{step.soWhat}</Line>
      <label className="mt-3 block text-sm text-ink-soft">
        What did we learn?
        <textarea
          value={note}
          maxLength={1000}
          rows={2}
          onChange={(e) => setNote(e.target.value)}
          className="mt-1 block w-full rounded-xl border border-stone-2 bg-white px-3 py-2 text-base text-ink"
        />
      </label>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={busy} className={btn.small} onClick={() => void save(step.id, true, note)}>
          Mark finished
        </button>
        {note.trim() !== savedNote && (
          <button type="button" disabled={busy} className={btn.small} onClick={() => void save(step.id, false, note)}>
            Save note
          </button>
        )}
      </div>
    </div>
  );
}
