import { datedChecklist, parseIsoDate } from "@/lib/checklist";
import { PLAN_TEMPLATE } from "@/lib/plan-template";

/**
 * The homepage's photo timeline: six of PLAN_TEMPLATE's tasks, under shorter
 * names. The due dates come from the template, so a couple sees the same dates
 * here, on /wedding-checklist and in the plan their account builds.
 */
export interface TimelineCard {
  label: string;
  /** The PLAN_TEMPLATE task this card stands for. */
  task: string;
  src: string;
  alt: string;
}

export const TIMELINE_CARDS: TimelineCard[] = [
  {
    label: "Tour venues",
    task: "Tour venues that fit your guest count and budget",
    src: "/media/guides/reception-table.webp",
    alt: "A long wood table set with candles and roses",
  },
  {
    label: "Book the photographer",
    task: "Book your photographer",
    src: "/media/home/camera.webp",
    alt: "A camera on a white table with greenery",
  },
  {
    label: "Get the dress and the tux",
    task: "Start shopping for wedding attire",
    src: "/media/home/dress-and-tux.webp",
    alt: "A couple in their wedding clothes holding hands",
  },
  {
    label: "Book the florist",
    task: "Book your florist",
    src: "/media/home/flowers.webp",
    alt: "Pink rose and white flower bouquets on a wooden table",
  },
  {
    label: "Order the cake",
    task: "Order the cake or dessert and schedule a tasting",
    src: "/media/home/cake.webp",
    alt: "A four-layer white cake with berries and pink flowers",
  },
  {
    label: "Plan the decor",
    task: "Plan décor, rentals and lighting",
    src: "/media/home/candlelit-roses.webp",
    alt: "Roses and floating candles in glass vases",
  },
];

/** Fails a test rather than a visitor if the template renames a task. */
export function missingTimelineTasks(): string[] {
  const titles = new Set(PLAN_TEMPLATE.flatMap((m) => m.deliverables.flatMap((d) => d.tasks.map((t) => t.title))));
  return TIMELINE_CARDS.filter((c) => !titles.has(c.task)).map((c) => c.task);
}

const DAY = 86_400_000;
const format = (iso: string, month: "short" | "long") =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month,
    day: "numeric",
    year: "numeric",
  });

export const longDate = (iso: string) => format(iso, "long");

/** Today as "YYYY-MM-DD" in the visitor's own time zone. */
export function localToday(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/** The guess used when a visitor asks what's first without a date: a year from today. */
export function yearFrom(today: string): string {
  return new Date((parseIsoDate(today) ?? Date.now()) + 365 * DAY).toISOString().slice(0, 10);
}

/**
 * Whether a typed date can carry a timeline. A date field reports half-typed
 * years ("0002-12-11"), so anything before today or over ten years out is
 * treated as not picked yet.
 */
export function usableWeddingDate(date: string, today: string): boolean {
  const d = parseIsoDate(date);
  const t = parseIsoDate(today);
  return d !== null && t !== null && d >= t && d - t <= 3660 * DAY;
}

export function homeTimeline(date: string, today: string): Array<TimelineCard & { when: string }> {
  const tasks = datedChecklist(date, today).flatMap((p) => p.tasks);
  return TIMELINE_CARDS.map((card) => {
    const task = tasks.find((t) => t.title === card.task);
    const when = !task?.due ? "" : task.due <= today ? "Now" : `By ${format(task.due, "short")}`;
    return { ...card, when };
  });
}

/**
 * Average US catering cost per guest, from The Knot 2026 Real Weddings Study
 * (theknot.com/content/average-cost-wedding-catering). Food only.
 */
export const CATERING_PER_GUEST = 80;
