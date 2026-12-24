import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const updateTitle = vi.fn();
vi.mock("@/app/vendor/actions", () => ({
  addVendorMedia: vi.fn(),
  deleteVendorMedia: vi.fn(),
  updateVendorMediaTitle: (...args: unknown[]) => updateTitle(...args),
}));
vi.mock("@/lib/supabase/browser", () => ({ supabaseBrowser: vi.fn() }));

import VendorMediaManager from "./vendor-media-manager";

const item = { id: "m1", image_url: "/a.jpg", title: "Spring Wediding", media_type: "photo", like_count: 0 };

function openEditor() {
  render(<VendorMediaManager orgId="o1" media={[item]} inFeed galleryLimit={null} />);
  fireEvent.click(screen.getByRole("button", { name: "Edit title: Spring Wediding" }));
  return screen.getByRole("textbox", { name: "Title" }) as HTMLInputElement;
}

describe("editing a gallery title", () => {
  beforeEach(() => updateTitle.mockReset());
  afterEach(cleanup);

  it("saves the corrected title and closes", async () => {
    updateTitle.mockResolvedValue({ error: null });
    const input = openEditor();
    expect(input.value).toBe("Spring Wediding");
    fireEvent.change(input, { target: { value: " Spring Wedding " } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("textbox", { name: "Title" })).toBeNull());
    expect(updateTitle).toHaveBeenCalledWith("m1", "Spring Wedding");
  });

  it("keeps the editor open and shows the error when saving fails", async () => {
    updateTitle.mockResolvedValue({ error: "Couldn't save the title. Please try again." });
    const input = openEditor();
    fireEvent.change(input, { target: { value: "New" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Couldn't save");
    expect(input.value).toBe("New");
  });

  it("changes nothing on cancel, Escape, or an unchanged title", () => {
    const input = openEditor();
    fireEvent.change(input, { target: { value: "Nope" } });
    fireEvent.keyDown(input, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: /Edit title/ }));
    expect((screen.getByRole("textbox", { name: "Title" }) as HTMLInputElement).value).toBe("Spring Wediding");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(updateTitle).not.toHaveBeenCalled();
  });

  it("can't save an empty title", () => {
    const input = openEditor();
    fireEvent.change(input, { target: { value: "   " } });
    expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
