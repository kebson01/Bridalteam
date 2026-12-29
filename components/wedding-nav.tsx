import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import { enabledTools, WEDDING_TOOLS } from "@/lib/wedding-tools";
import FeatureTips from "@/components/feature-tips";
import { tipsFor } from "@/lib/feature-tips";

type NavKey = "overview" | "details" | (typeof WEDDING_TOOLS)[number]["key"];

/**
 * Sub-navigation across a wedding's sections. Shows the overview, the tools
 * the couple has switched on (see lib/wedding-tools.ts), a shortcut to the tool
 * marketplace, and details. `active` highlights the current one.
 *
 * Pages that already loaded `enabled_tools` pass it in; otherwise this reads it.
 */
export default async function WeddingNav({
  weddingId,
  active,
  enabled,
}: {
  weddingId: string;
  active: NavKey;
  enabled?: string[] | null;
}) {
  let stored = enabled;
  if (stored === undefined) {
    const supabase = await supabaseServer();
    const { data } = await supabase
      .from("weddings")
      .select("enabled_tools")
      .eq("id", weddingId)
      .maybeSingle();
    stored = (data?.enabled_tools as string[] | null) ?? null;
  }

  // A tool that's switched off still gets a pill while you're on its page, so
  // following an old link never leaves you somewhere the nav doesn't know about.
  const tools = enabledTools(stored);
  const activeTool = WEDDING_TOOLS.find((t) => t.key === active);
  if (activeTool && !tools.includes(activeTool)) tools.push(activeTool);

  const items: { key: string; label: string; href: string }[] = [
    { key: "overview", label: "Overview", href: `/w/${weddingId}` },
    // The Website builder is the Design section of the Website tab, not a
    // pill of its own (app/w/[id]/website/page.tsx).
    ...tools.map((t) => ({ key: t.key, label: t.nav, href: t.path(weddingId) })),
    // Last: details are set at onboarding and edited rarely, so this sits at the
    // end rather than competing with the day-to-day sections.
    { key: "details", label: "Details", href: `/w/${weddingId}/details` },
  ];

  // "How it works" for this page, at the end of the row (components/feature-tips.tsx).
  const tips = tipsFor(active);

  return (
    // Wraps on narrow screens — a full set of pills doesn't fit one mobile row.
    <nav className="mt-4 flex flex-wrap items-center gap-1">
      {items.map((it) => (
        <Link
          key={it.key}
          href={it.href}
          className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
            it.key === active
              ? "bg-brand-btn text-white"
              : "text-ink-soft hover:bg-stone-4 hover:text-brand-text"
          }`}
        >
          {it.label}
        </Link>
      ))}
      <Link
        href={`/w/${weddingId}#tools`}
        className="rounded-full border border-dashed border-stone-5 px-3.5 py-1.5 text-sm font-medium text-ink-soft/70 transition-colors hover:border-brand hover:text-brand-text"
      >
        + Add tools
      </Link>
      {tips && <FeatureTips page={active} tips={tips} />}
    </nav>
  );
}
