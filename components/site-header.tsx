"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { SHOW_COMMUNITY, SHOW_VENDOR_DIRECTORY } from "@/lib/flags";
import { HEADER_SOCIAL } from "@/lib/social-profiles";
import { SIGNUP_URL, LOGIN_URL } from "@/lib/config";
import { supabaseBrowser } from "@/lib/supabase/browser";
import NotificationsBell from "@/components/notifications-bell";

/**
 * Primary navigation. Identical whether or not you're signed in, so the header
 * doesn't reshuffle on login; auth-specific actions — Dashboard, account, log
 * out — live in the right-hand cluster instead.
 *
 * Community and Find Vendors are gated, and the gate is the point: both pages
 * render an honest empty state today, so a tab for either one spends a
 * visitor's first click telling them nobody else is here. The footer already
 * hid Find Vendors behind this flag while the header advertised it, which is
 * how the two ended up disagreeing about whether the directory was ready —
 * both now read the same flags, so they cannot drift apart again.
 *
 * Neither page is removed or blocked. Someone who follows a direct link, or a
 * vendor checking their own listing, still gets there.
 */
const NAV = [
  ...(SHOW_COMMUNITY ? [{ label: "Community", href: "/community" }] : []),
  { label: "Timeline", href: "/wedding-checklist" },
  { label: "Budget", href: "/wedding-budget-calculator" },
  { label: "Ideas", href: "/inspiration" },
  // "Vendor" is a word many couples haven't met yet, so the menu doesn't use it.
  ...(SHOW_VENDOR_DIRECTORY ? [{ label: "Who to hire", href: "/vendors" }] : []),
  // Questions, real weddings, guides, pricing and the vendor sign-up are in
  // the footer: the owner wants this menu to hold only what a couple plans with.
];

type Viewer = { id: string; name: string; firstName: string; avatar: string; email: string };

/**
 * Which homes this viewer actually has.
 *
 * Both pages already handle the dual-role case — someone planning their own
 * wedding while listing their business. /dashboard asks for a couple or
 * planner_company org specifically and /vendor asks for a vendor org, each
 * with a comment explaining that reading "whichever org_members row comes
 * back first" sent such a user to the wrong home on row order.
 *
 * The navigation never got the same treatment. It offered one link,
 * "Dashboard", and /dashboard redirects a vendor-ONLY user on to /vendor — so
 * single-role vendors reached their listing by accident of that redirect,
 * and a dual-role vendor had no link to it at all. Their only route was a
 * button on /account that said "Manage billing".
 *
 * `null` means not determined yet (or the lookup failed). Everything below
 * treats that as "just show Dashboard", which is exactly today's behaviour —
 * so a failed lookup degrades to the status quo rather than hiding a link
 * someone needs.
 */
type Roles = { vendor: boolean; couple: boolean } | null;

function toViewer(user: {
  id?: string;
  email?: string;
  user_metadata?: { full_name?: string; avatar_url?: string };
} | null): Viewer | null {
  if (!user) return null;
  const email = user.email ?? "";
  const name = (user.user_metadata?.full_name ?? "").trim();
  const firstName = name.split(/\s+/)[0] || email.split("@")[0] || "there";
  return { id: user.id ?? "", name, firstName, avatar: user.user_metadata?.avatar_url ?? "", email };
}

/**
 * Tracks the signed-in viewer (name + avatar), so the header can greet them and
 * show "Dashboard / Log out" instead of "Log in / Start free". `signedIn` is
 * `null` until determined — we render the signed-out buttons until we know,
 * which is the common case.
 */
function useViewer() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [roles, setRoles] = useState<Roles>(null);

  useEffect(() => {
    const supabase = supabaseBrowser();

    // RLS ("Members read their org") already scopes this to orgs the caller
    // belongs to, so no filter is needed and none should be added — a client
    // filter here would be decoration, not access control.
    async function loadRoles() {
      try {
        const { data, error } = await supabase.from("organizations").select("type");
        if (error) throw new Error(`${error.code}: ${error.message}`);
        const types = (data ?? []).map((o: { type: string | null }) => o.type);
        setRoles({
          vendor: types.includes("vendor"),
          couple: types.some((t) => t === "couple" || t === "planner_company"),
        });
      } catch (err) {
        // Leave roles null: the header falls back to the single Dashboard
        // link, which is what it has always shown.
        console.error("header: could not resolve viewer roles:", err);
        setRoles(null);
      }
    }

    supabase.auth.getUser().then(({ data }) => {
      setSignedIn(!!data.user);
      setViewer(toViewer(data.user));
      if (data.user) void loadRoles();
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setSignedIn(!!session);
      setViewer(toViewer(session?.user ?? null));
      // Roles belong to the account, so they have to be re-resolved on a
      // switch and cleared on sign-out — otherwise the previous user's
      // "Vendor account" link survives into the next session.
      if (session) void loadRoles();
      else setRoles(null);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  return { signedIn, viewer, roles };
}

/**
 * The signed-in destinations to offer, in order.
 *
 * A vendor-only viewer gets "Vendor account" rather than "Dashboard": the
 * destination is the same either way thanks to the /dashboard redirect, but
 * the label stops describing a page they never see. A dual-role viewer gets
 * both, which is the whole point of this function.
 */
export function homeLinks(roles: Roles): Array<{ label: string; href: string }> {
  const DASHBOARD = { label: "Dashboard", href: "/dashboard" };
  const VENDOR = { label: "Vendor account", href: "/vendor" };
  if (!roles) return [DASHBOARD];
  if (roles.vendor && roles.couple) return [DASHBOARD, VENDOR];
  if (roles.vendor) return [VENDOR];
  return [DASHBOARD];
}

/** Initials fallback for the avatar chip. */
function initialsOf(v: Viewer): string {
  const source = v.name || v.email.split("@")[0] || "";
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  const chars = parts.length >= 2 ? parts[0][0] + parts[1][0] : source.slice(0, 2);
  return chars.toUpperCase() || "?";
}

function Avatar({ viewer, size }: { viewer: Viewer | null; size: "sm" | "md" }) {
  const box = size === "sm" ? "h-8 w-8 text-xs" : "h-9 w-9 text-sm";
  return viewer?.avatar ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={viewer.avatar} alt="" className={`${box} flex-none rounded-full object-cover`} />
  ) : (
    <span
      className={`${box} flex flex-none items-center justify-center rounded-full bg-brand/15 font-semibold text-brand-text`}
    >
      {viewer ? initialsOf(viewer) : ""}
    </span>
  );
}

/**
 * The signed-in cluster used to spell everything out side by side — home
 * links, bell, a "Hi, name" pill and a Log out button — which made the header
 * the busiest thing on every page. The greeting, account settings, secondary
 * homes and log out now live behind the avatar.
 */
function AccountMenu({
  viewer,
  homes,
  onLogout,
}: {
  viewer: Viewer | null;
  homes: Array<{ label: string; href: string }>;
  onLogout: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const item =
    "block w-full rounded-lg px-3 py-2 text-left text-sm text-ink-soft transition-colors hover:bg-stone-4 hover:text-brand-text";

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        className="flex items-center rounded-full ring-offset-2 transition-shadow hover:ring-2 hover:ring-stone-2 focus-visible:ring-2 focus-visible:ring-brand"
      >
        <Avatar viewer={viewer} size="sm" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full mt-3 w-60 rounded-2xl border border-stone-2 bg-white p-2 shadow-card"
        >
          <div className="border-b border-stone-2 px-3 pb-3 pt-2">
            <p className="truncate text-sm font-semibold text-ink">
              {viewer ? `Hi, ${viewer.firstName}` : "Your account"}
            </p>
            {viewer?.email && <p className="truncate text-xs text-ink-soft/70">{viewer.email}</p>}
          </div>
          <div className="py-1">
            {homes.map((home) => (
              <Link key={home.href} href={home.href} role="menuitem" onClick={() => setOpen(false)} className={item}>
                {home.label}
              </Link>
            ))}
            <Link href="/account" role="menuitem" onClick={() => setOpen(false)} className={item}>
              Account settings
            </Link>
          </div>
          <div className="border-t border-stone-2 pt-1">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
              className={item}
            >
              Log out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function SiteHeader() {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const { signedIn, viewer, roles } = useViewer();
  const homes = homeLinks(roles);
  const pathname = usePathname();
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  async function logout() {
    await supabaseBrowser().auth.signOut();
    setOpen(false);
    router.push("/");
    router.refresh();
  }

  // The admin app has its own top bar (components/admin/admin-shell.tsx).
  if (pathname.startsWith("/admin")) return null;

  return (
    <header className="sticky top-0 z-50 border-b border-stone-2/70 bg-white/85 backdrop-blur-md print:hidden">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3 lg:gap-6">
        <Link href="/" className="flex items-center" aria-label="Bridal Team home">
          <Image
            src="/brand/logo.svg"
            alt="Bridal Team"
            width={173}
            height={44}
            priority
            unoptimized
            className="h-9 w-auto sm:h-10"
          />
        </Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? "page" : undefined}
              className={`whitespace-nowrap rounded-full px-2.5 py-2 text-sm font-medium transition-colors xl:px-3.5 ${
                isActive(item.href)
                  ? "bg-brand/10 text-brand-text"
                  : "text-ink-soft/80 hover:text-brand-text"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto hidden shrink-0 items-center gap-3 whitespace-nowrap lg:flex">
          {signedIn ? (
            <>
              <Link
                href={homes[0].href}
                className="rounded-full border border-stone-2 px-4 py-2 text-sm font-semibold text-ink transition-colors hover:border-brand hover:text-brand-text"
              >
                {homes[0].label}
              </Link>
              {viewer && <NotificationsBell userId={viewer.id} />}
              <AccountMenu viewer={viewer} homes={homes.slice(1)} onLogout={logout} />
            </>
          ) : (
            <>
              <Link
                href={LOGIN_URL}
                className="rounded-full px-3.5 py-2 text-sm font-medium text-ink-soft/80 transition-colors hover:text-brand-text"
              >
                Log in
              </Link>
            </>
          )}
        </div>

        <div className="ml-auto flex shrink-0 items-center lg:-mr-2.5 lg:ml-0">
          {signedIn && viewer && (
            <div className="mr-1 lg:hidden">
              <NotificationsBell userId={viewer.id} />
            </div>
          )}
          {HEADER_SOCIAL.map((s) => (
            <a
              key={s.label}
              href={s.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Bridal Team on ${s.label}`}
              className="flex h-11 w-10 items-center justify-center text-ink transition-colors hover:text-brand-text lg:w-11"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d={s.d} />
              </svg>
            </a>
          ))}
        <button
          type="button"
          aria-label="Toggle menu"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex h-10 w-10 items-center justify-center rounded-lg text-ink lg:hidden"
        >
          <svg width="22" height="16" viewBox="0 0 23 15.3" fill="currentColor">
            <path d="M0,0h23v2.6H0V0 M0,6.4h23v2.6H0V6.4 M0,12.8h23v2.6H0V12.8z" />
          </svg>
        </button>
        </div>
      </div>

      {open && (
        <nav className="border-t border-stone-2 bg-white px-5 py-4 lg:hidden">
          <ul className="flex flex-col gap-1">
            {NAV.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="block rounded-lg px-3 py-2.5 text-sm font-medium text-ink-soft hover:bg-stone-4"
                >
                  {item.label}
                </Link>
              </li>
            ))}
            {signedIn ? (
              <>
                {homes.map((home) => (
                  <li key={home.href}>
                    <Link
                      href={home.href}
                      onClick={() => setOpen(false)}
                      className="block rounded-lg px-3 py-2.5 text-sm font-medium text-ink-soft hover:bg-stone-4"
                    >
                      {home.label}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link
                    href="/account"
                    onClick={() => setOpen(false)}
                    className="mb-1 flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-stone-4"
                  >
                    <Avatar viewer={viewer} size="md" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-ink">
                        {viewer ? `Hi, ${viewer.firstName}` : "Account"}
                      </span>
                      <span className="block text-xs text-ink-soft/70">Account settings</span>
                    </span>
                  </Link>
                </li>
                <li className="pt-2">
                  <button
                    type="button"
                    onClick={logout}
                    className="block w-full rounded-full border border-stone-2 px-5 py-3 text-center text-sm font-semibold text-ink-soft"
                  >
                    Log out
                  </button>
                </li>
              </>
            ) : (
              <>
                <li>
                  <Link
                    href={LOGIN_URL}
                    onClick={() => setOpen(false)}
                    className="block rounded-lg px-3 py-2.5 text-sm font-medium text-ink-soft hover:bg-stone-4"
                  >
                    Log in
                  </Link>
                </li>
                <li className="pt-2">
                  <Link
                    href={SIGNUP_URL}
                    onClick={() => setOpen(false)}
                    className="block rounded-full bg-gradient-to-r from-brand-btn to-brand-btn-dark px-5 py-3 text-center text-sm font-semibold text-white"
                  >
                    Start free
                  </Link>
                </li>
              </>
            )}
          </ul>
        </nav>
      )}
    </header>
  );
}
