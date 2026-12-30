import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const track = vi.fn();
const gaEvent = vi.fn();
vi.mock("@/lib/events", () => ({ track: (...a: unknown[]) => track(...a) }));
vi.mock("@/lib/google-analytics", () => ({ gaEvent: (...a: unknown[]) => gaEvent(...a) }));

import HomeGuestCost from "./home-guest-cost";

describe("HomeGuestCost", () => {
  it("prices the guest list and counts the slider once", () => {
    render(<HomeGuestCost />);
    expect(screen.getByText("$6,000")).toBeInTheDocument();
    const slider = screen.getByLabelText("Guests");
    fireEvent.change(slider, { target: { value: "100" } });
    fireEvent.change(slider, { target: { value: "150" } });
    expect(screen.getByText("$12,000")).toBeInTheDocument();
    expect(track.mock.calls).toEqual([["guest_cost", "/"]]);
    expect(gaEvent).toHaveBeenCalledTimes(1);
  });
});
