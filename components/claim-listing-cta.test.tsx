import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const { requestClaimByWorkEmail, requestListingClaimLink } = vi.hoisted(() => ({
  requestClaimByWorkEmail: vi.fn(),
  requestListingClaimLink: vi.fn(),
}));
vi.mock("@/app/v/[id]/claim-actions", () => ({ requestClaimByWorkEmail, requestListingClaimLink }));

import ClaimListingCta from "@/components/vendor/claim-listing-cta";

async function fillIn(maskedEmail: string | null) {
  const user = userEvent.setup();
  render(<ClaimListingCta orgId="o1" businessName="Her Florist" maskedEmail={maskedEmail} />);
  await user.click(screen.getByRole("button", { name: "Claim it" }));
  if (maskedEmail) await user.click(screen.getByRole("button", { name: /no longer use that address/i }));
  await user.type(screen.getByLabelText("Your name"), "Maria");
  await user.type(screen.getByLabelText("Work email"), "maria@herflorist.com");
  await user.click(screen.getByRole("button", { name: "Claim this page" }));
}

beforeEach(() => requestClaimByWorkEmail.mockReset());

describe("ClaimListingCta", () => {
  it("asks for a work email when there's none on file, and says where the link went", async () => {
    requestClaimByWorkEmail.mockResolvedValue({ error: null, outcome: "sent" });
    await fillIn(null);
    expect(await screen.findByRole("status")).toHaveTextContent("maria@herflorist.com");
    expect(requestClaimByWorkEmail.mock.calls[0][0]).toBe("o1");
  });

  it("offers the same form when the address on file is out of use", async () => {
    requestClaimByWorkEmail.mockResolvedValue({ error: null, outcome: "review" });
    await fillIn("ow•••@old.com");
    expect(await screen.findByRole("status")).toHaveTextContent(/check your request/i);
  });

  it("keeps what they typed when something is wrong", async () => {
    requestClaimByWorkEmail.mockResolvedValue({ error: "Please try again tomorrow.", outcome: null });
    await fillIn(null);
    expect(await screen.findByRole("alert")).toHaveTextContent("Please try again tomorrow.");
    expect(screen.getByLabelText("Work email")).toHaveValue("maria@herflorist.com");
  });
});
