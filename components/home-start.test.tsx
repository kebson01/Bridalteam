import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import HomeStart from "./home-start";

describe("HomeStart", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 30, 12));
  });
  afterEach(() => vi.useRealTimers());

  const field = () => screen.getByLabelText("Wedding date");

  it("shows no timeline until a date is picked, then dates each step", () => {
    render(<HomeStart />);
    expect(screen.queryByText("Tour venues")).toBeNull();
    fireEvent.change(field(), { target: { value: "2027-12-11" } });
    expect(screen.getByRole("heading", { name: "December 11, 2027" })).toBeInTheDocument();
    expect(screen.getByText("By Jan 15, 2027")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Save your timeline" })).toHaveAttribute(
      "href",
      "/auth/signup?next=%2Fonboarding%3Fdate%3D2027-12-11",
    );
  });

  it("guesses a year out when the button is used with no date", () => {
    render(<HomeStart />);
    fireEvent.click(screen.getByRole("button", { name: "See what’s first" }));
    expect(field()).toHaveValue("2027-12-30");
    expect(screen.getByText("Tour venues")).toBeInTheDocument();
  });

  it("explains a past date instead of dating a timeline from it", () => {
    render(<HomeStart />);
    fireEvent.change(field(), { target: { value: "2026-01-01" } });
    fireEvent.click(screen.getByRole("button", { name: "See what’s first" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Pick a date from today on");
    expect(screen.queryByText("Tour venues")).toBeNull();
  });
});
