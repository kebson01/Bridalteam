import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/app/v/[id]/claim-actions", () => ({ requestClaimByWorkEmail: vi.fn(), requestListingClaimLink: vi.fn() }));
vi.mock("@/app/vendor/review-actions", () => ({ submitReview: vi.fn(), deleteReview: vi.fn(), listVendorReviews: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh() {}, push() {} }), usePathname: () => "/" }));

import VendorProfileView, { type ProfileVendor } from "./profile-view";
import { entitlements } from "@/lib/tiers";

vi.stubGlobal("fetch", vi.fn(async () => new Response()));

const show = (v: Partial<ProfileVendor>, canReceiveInquiries = false) =>
  render(
    <VendorProfileView
      vendor={{ org_id: "o1", business_name: "954 Catering", category: "Caterer", description: null, city: "Davie", region: "FL", website: null, email: null, phone: null, logo_url: null, cover_url: null, ...v }}
      media={[]}
      stories={[]}
      reviews={[]}
      ent={{ ...entitlements("free"), canReceiveInquiries }}
      user={null}
      claimOffer={{ maskedEmail: null }}
    />,
  );
const before = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

describe("a vendor's page", () => {
  it("opens with the name and contact details, not a box of initials", () => {
    show({ phone: "954-555-0100" });
    const name = screen.getByRole("heading", { level: 1 });
    const call = screen.getByRole("link", { name: "Call 954-555-0100" });
    expect(call).toHaveAttribute("href", "tel:9545550100");
    expect(before(name, call)).toBe(true);
    expect(before(call, screen.getByRole("heading", { name: "Is this your business?" }))).toBe(true);
    expect(document.querySelector(".aspect-\\[4\\/3\\]")).toBeNull();
  });

  it("offers the website, not a Contact button, when that is all there is", () => {
    show({ website: "https://954catering.example" });
    expect(screen.getAllByRole("link", { name: "Visit website" })).toHaveLength(2);
    expect(screen.queryAllByRole("link", { name: "Contact" })).toHaveLength(1); // the section tab
    expect(screen.getAllByText(/Their website is the best way/).length).toBeGreaterThan(0);
  });

  it("says so when there is no way to reach them", () => {
    show({});
    expect(screen.getAllByText(/don't have contact details/).length).toBeGreaterThan(0);
  });

  it("brings a couple back to this vendor's reviews after logging in", () => {
    show({});
    const login = screen.getAllByRole("link", { name: "Log in" })[0]!;
    expect(new URL(login.getAttribute("href")!, "https://x.test").searchParams.get("next")).toBe("/v/o1#reviews");
  });
});
