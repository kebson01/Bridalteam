import Image from "next/image";
import Link from "next/link";
import { SHOW_VENDOR_DIRECTORY } from "@/lib/flags";
import { LOGIN_URL } from "@/lib/config";
import { FACEBOOK, INSTAGRAM } from "@/lib/social-profiles";
import InstallAppLink from "@/components/install-app-link";

// One flat, wrapping row of links — no more three-column tower.
const LINKS = [
  { label: "Ask a Question", href: "/planner" },
  { label: "Wedding Website", href: "/wedding-website" },
  { label: "Budget Calculator", href: "/wedding-budget-calculator" },
  { label: "Guest List & RSVP", href: "/wedding-rsvp" },
  { label: "Seating Chart", href: "/wedding-seating-chart" },
  { label: "Checklist", href: "/wedding-checklist" },
  ...(SHOW_VENDOR_DIRECTORY ? [{ label: "Who to Hire", href: "/vendors" }] : []),
  { label: "Inspiration", href: "/inspiration" },
  { label: "Real Weddings", href: "/real-weddings" },
  { label: "Guides", href: "/guides" },
  { label: "For Vendors", href: "/for-vendors" },
  { label: "Pricing", href: "/pricing" },
  { label: "Blog", href: "/blog" },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
  { label: "Privacy", href: "/privacy" },
  { label: "Terms", href: "/terms" },
  { label: "Log in", href: LOGIN_URL },
];

const SOCIAL = [
  INSTAGRAM,
  FACEBOOK,
  { label: "Pinterest", href: "https://www.pinterest.com/bridalteam", d: "M12 2a10 10 0 0 0-3.6 19.3c-.1-.8-.2-2 0-2.9l1.2-5s-.3-.6-.3-1.5c0-1.4.8-2.4 1.8-2.4.9 0 1.3.6 1.3 1.4 0 .9-.5 2.2-.8 3.4-.2 1 .5 1.8 1.5 1.8 1.8 0 3-2.3 3-5 0-2-1.4-3.5-3.9-3.5a4.5 4.5 0 0 0-4.7 4.5c0 .9.3 1.5.7 2 .2.2.2.3.1.5l-.2.9c-.1.3-.3.4-.6.2-1.2-.5-1.8-1.9-1.8-3.5 0-2.6 2.2-5.7 6.6-5.7 3.5 0 5.8 2.5 5.8 5.3 0 3.6-2 6.3-5 6.3-1 0-1.9-.5-2.2-1.1l-.6 2.4c-.2.8-.7 1.7-1 2.3A10 10 0 1 0 12 2Z" },
];

export default function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="border-t border-stone-2 bg-white text-ink print:hidden">
      <div className="mx-auto max-w-6xl px-5 py-7">
        <div className="flex items-center justify-between gap-4">
          <Image
            src="/brand/logo.svg"
            alt="Bridal Team"
            width={173}
            height={44}
            unoptimized
            className="h-8 w-auto"
          />
          <div className="-mr-2.5 flex">
            {SOCIAL.map((s) => (
              <a
                key={s.label}
                href={s.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={s.label}
                className="flex h-11 w-11 items-center justify-center rounded-full text-ink transition-colors hover:text-brand-text"
              >
                <svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor">
                  <path d={s.d} />
                </svg>
              </a>
            ))}
          </div>
        </div>

        <nav className="mt-5 flex flex-wrap gap-x-5 gap-y-2">
          {LINKS.map((l) => (
            <Link
              key={l.label}
              href={l.href}
              className="text-[15px] text-ink-soft transition-colors hover:text-brand-text"
            >
              {l.label}
            </Link>
          ))}
          <InstallAppLink className="text-[15px] text-ink-soft transition-colors hover:text-brand-text" />
        </nav>

        <p className="mt-5 border-t border-stone-2 pt-4 text-xs text-ink-soft/80">
          © {year} Bridal Team. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
