"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { gaEvent } from "@/lib/google-analytics";
import { INVITE_ROLE_LABELS } from "@/lib/invite-roles";

/**
 * Two things happen on the server and only then land on a page: a couple sets
 * up their wedding (?new=1) and someone accepts an invite (?joined=<role>).
 * This tells Google Analytics once, then drops the marker so a reload isn't
 * counted again. Only a known role is passed on, never free text.
 */
export default function ArrivalCounts() {
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const joined = query.get("joined");
    const isNew = query.get("new") === "1";
    if (!joined && !isNew) return;
    // The Google tag loads just after the page does.
    const timer = setTimeout(() => {
      if (isNew) gaEvent({ name: "couple_joined", params: {} });
      if (joined) {
        const known = INVITE_ROLE_LABELS.some(([value]) => value === joined);
        gaEvent({ name: "invite_joined", params: { invite_role: known ? joined : "other" } });
      }
      router.replace(pathname, { scroll: false });
    }, 3000);
    return () => clearTimeout(timer);
  }, [router, pathname]);
  return null;
}
