import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const h = vi.hoisted(() => ({
  listPostComments: vi.fn(),
  updatePostComment: vi.fn(),
  renameGroup: vi.fn(),
}));
vi.mock("@/app/community/actions", () => ({
  ...h,
  addPostComment: vi.fn(), deletePostComment: vi.fn(), createEvent: vi.fn(), createGroup: vi.fn(),
  deleteEvent: vi.fn(), joinGroup: vi.fn(), updateEvent: vi.fn(),
  listGroupMembers: vi.fn(), addGroupMembers: vi.fn(), removeGroupMember: vi.fn(),
}));

import EditText from "./edit-text";
import PostComments from "./community/post-comments";
import CommunityManager from "./dashboard/community-manager";

afterEach(cleanup);

describe("EditText", () => {
  it("recovers when saving throws", async () => {
    const onClose = vi.fn();
    render(<EditText fields={[{ name: "a", label: "A", value: "x" }]} onSave={() => Promise.reject(new Error("net"))} onClose={onClose} />);
    fireEvent.change(screen.getByLabelText("A"), { target: { value: "y" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Couldn’t save");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("sends every field, and lets an optional one be cleared", async () => {
    const onSave = vi.fn().mockResolvedValue(null);
    const onClose = vi.fn();
    render(
      <EditText
        fields={[{ name: "a", label: "A", value: "x", required: true }, { name: "b", label: "B", value: "old" }]}
        onSave={onSave}
        onClose={onClose}
      />,
    );
    fireEvent.change(screen.getByLabelText("B"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onSave).toHaveBeenCalledWith({ a: "x", b: "" });
  });
});

describe("who can edit", () => {
  it("offers Edit only on your own reply, and shows the new text once saved", async () => {
    const base = { author_avatar: null, created_at: "2026-12-24T00:00:00Z" };
    h.listPostComments.mockResolvedValue([
      { ...base, id: "c1", user_id: "me", author_name: "Me", body: "teh cake" },
      { ...base, id: "c2", user_id: "other", author_name: "Other", body: "nice" },
    ]);
    h.updatePostComment.mockResolvedValue({ ok: true });
    render(<PostComments postId="p1" userId="me" />);
    await screen.findByText("teh cake");
    expect(screen.getAllByRole("button", { name: "Edit reply" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Edit reply" }));
    fireEvent.change(screen.getByLabelText("Your reply"), { target: { value: "the cake" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("the cake");
    expect(h.updatePostComment).toHaveBeenCalledWith("c1", "the cake");
  });

  it("offers Edit only on groups you own", () => {
    const g = { join_code: "ABC123", kind: "custom", is_public: false };
    render(
      <CommunityManager
        viewerId="me"
        initialEvents={[]}
        initialGroups={[{ ...g, id: "g1", name: "Mine", owner_id: "me" }, { ...g, id: "g2", name: "Theirs", owner_id: "other" }]}
      />,
    );
    expect(screen.getByRole("button", { name: "Edit Mine" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Edit Theirs" })).toBeNull();
  });
});
