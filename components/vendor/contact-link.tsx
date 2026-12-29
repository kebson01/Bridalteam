"use client";

import { track } from "@/lib/events";

/** A vendor's phone number or email address, counting the click as a couple getting in touch. */
export default function VendorContactLink({
  orgId,
  kind,
  value,
  className,
  children,
}: {
  orgId: string;
  kind: "phone" | "email";
  value: string;
  className?: string;
  children: React.ReactNode;
}) {
  const href = kind === "phone" ? `tel:${value.replace(/[^\d+]/g, "")}` : `mailto:${value}`;
  return (
    <a href={href} onClick={() => track(kind === "phone" ? "contact_phone" : "contact_email", `/v/${orgId}`)} className={className}>
      {children}
    </a>
  );
}
