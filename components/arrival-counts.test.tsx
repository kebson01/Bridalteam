import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

const gaEvent = vi.fn();
const router = { replace: vi.fn() };
vi.mock("@/lib/google-analytics", () => ({ gaEvent: (...a: unknown[]) => gaEvent(...a) }));
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/w/1" }));

import ArrivalCounts from "./arrival-counts";

function arrive(query: string) {
  window.history.replaceState({}, "", `/w/1${query}`);
  render(<ArrivalCounts />);
  vi.advanceTimersByTime(3500);
}

describe("ArrivalCounts", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
  });
  afterEach(() => vi.useRealTimers());

  it("counts a new couple", () => {
    arrive("?new=1");
    expect(gaEvent.mock.calls).toEqual([[{ name: "couple_joined", params: {} }]]);
    expect(router.replace).toHaveBeenCalledWith("/w/1", { scroll: false });
  });

  it("counts a joined invite with its role", () => {
    arrive("?joined=bridesmaid");
    expect(gaEvent.mock.calls).toEqual([[{ name: "invite_joined", params: { invite_role: "bridesmaid" } }]]);
  });

  it("never passes on text it doesn't know", () => {
    arrive("?joined=someone%40example.com");
    expect(gaEvent.mock.calls).toEqual([[{ name: "invite_joined", params: { invite_role: "other" } }]]);
  });

  it("does nothing on an ordinary visit", () => {
    arrive("");
    expect(gaEvent).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });
});
