import Link from "next/link";
import PlannerChat from "./planner-chat";
import { LAUNCH_CITY } from "@/lib/site";

// The one example city a visitor sees on the homepage. It reads as a signal of
// who the site is for, so it tracks the launch market rather than being
// hard-coded — see LAUNCH_CITY in lib/site.ts.
const QUICK_PROMPTS = [
  "What should we do first?",
  `What could 120 guests cost in ${LAUNCH_CITY}?`,
  "Which vendors should we book first?",
  "What goes with a rustic fall wedding?",
];

export default function AIPlanner() {
  return (
    <section id="planner" className="scroll-mt-24 py-16">
      <div className="mx-auto grid max-w-6xl items-start gap-10 px-5 lg:grid-cols-[0.85fr_1.15fr]">
        <div className="lg:sticky lg:top-28">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-brand/30 bg-brand-wash px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-text">
            <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-brand" /> Got a question?
          </span>
          <h2 className="mt-4 text-3xl font-medium leading-tight text-ink sm:text-4xl">
            What are you <span className="text-brand">stuck on?</span>
          </h2>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-ink-soft/80">
            Maybe it&rsquo;s when to book the photographer, what 120 guests could cost or who should sit where. Ask it
            here, any time of day, and you&rsquo;ll get an answer right away.
          </p>
          <Link
            href="/planner"
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-brand-btn to-brand-btn-dark px-7 py-3 text-sm font-semibold text-white transition-transform hover:-translate-y-0.5"
          >
            Open the question page <span aria-hidden>→</span>
          </Link>
        </div>

        {/* min-w-0: a grid item won't shrink below its content otherwise, and the
            one-line row of prompt chips would stretch the page past the screen. */}
        <div className="min-w-0">
          <PlannerChat quickPrompts={QUICK_PROMPTS} />
        </div>
      </div>
    </section>
  );
}
