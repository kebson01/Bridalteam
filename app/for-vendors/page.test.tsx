import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const data = vi.hoisted(() => ({ vendors: null as unknown }));
vi.mock("@/lib/vendor-directory-data", () => ({ loadDirectory: async () => data.vendors }));

import ForVendorsPage from "./page";

const vendor = (org_id: string, business_name: string) => ({ org_id, business_name, category: "Bar service", city: "Miami", region: "FL", description: null });
const open = async (business?: string) => render(await ForVendorsPage({ searchParams: Promise.resolve({ business }) }));

describe("/for-vendors", () => {
  it("offers finding a listing before adding one", async () => {
    data.vendors = [vendor("a", "Fire Water Bars")];
    await open();
    const find = screen.getByRole("button", { name: "Find my business" });
    const add = screen.getByRole("link", { name: "Add a new business" });
    expect(find.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(add).toHaveAttribute("href", "/auth/signup?next=%2Fonboarding%3Ftype%3Dvendor");
  });

  it("links a match to the claim box on its page", async () => {
    data.vendors = [vendor("a", "Fire Water Bars"), vendor("b", "Other Bars")];
    await open("firewater bars");
    expect(screen.getByRole("link", { name: /Fire Water Bars/ })).toHaveAttribute("href", "/v/a#claim");
    expect(screen.queryByText("Other Bars")).toBeNull();
  });

  it("says when nothing matches, and when it couldn't look", async () => {
    data.vendors = [vendor("a", "Fire Water Bars")];
    const { unmount } = await open("Nobody Here");
    expect(screen.getByRole("status")).toHaveTextContent("No page found");
    unmount();
    data.vendors = null;
    await open("Fire Water Bars");
    expect(screen.getByRole("alert")).toHaveTextContent("couldn’t search");
    expect(screen.queryByText(/No page found/)).toBeNull();
  });
});
