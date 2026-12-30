"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { gaEvent } from "@/lib/google-analytics";

/** Counts a joined invite in Google Analytics, then drops ?joined so a reload isn't counted again. */
export default function InviteJoined() {
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("joined") !== "1") return;
    // The Google tag loads just after the page does.
    const timer = setTimeout(() => {
      gaEvent({ name: "invite_joined", params: {} });
      router.replace(pathname);
    }, 3000);
    return () => clearTimeout(timer);
  }, [router, pathname]);
  return null;
}
