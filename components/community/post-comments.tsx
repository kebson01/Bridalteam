"use client";

import { useEffect, useState, useTransition } from "react";
import {
  addPostComment,
  deletePostComment,
  updatePostComment,
  listPostComments,
  type PostComment,
} from "@/app/community/actions";
import EditText, { EditButton } from "@/components/edit-text";

/** Comment thread under a post. Loads on expand. */
export default function PostComments({
  postId,
  userId,
  onCountChange,
}: {
  postId: string;
  userId: string;
  onCountChange?: (delta: number) => void;
}) {
  const [comments, setComments] = useState<PostComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let active = true;
    setLoading(true);
    listPostComments(postId).then((c) => {
      if (active) {
        // null means the query failed; [] means there are genuinely no comments.
        setLoadFailed(c === null);
        setComments(c ?? []);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [postId]);

  function submit() {
    const body = text.trim();
    if (!body) return;
    setError(null);
    startTransition(async () => {
      const res = await addPostComment(postId, body);
      if (res.ok) {
        setComments((cs) => [...cs, res.comment]);
        setText("");
        onCountChange?.(1);
      } else if (res.error && res.error !== "empty" && res.error !== "sign_in") {
        setError(res.error);
      }
    });
  }

  function remove(id: string) {
    startTransition(async () => {
      const res = await deletePostComment(id);
      if (res.ok) {
        setComments((cs) => cs.filter((c) => c.id !== id));
        onCountChange?.(-1);
      }
    });
  }

  return (
    <div className="mt-3 border-t border-stone-2 pt-3">
      <div className="space-y-3">
        {loading ? (
          <p className="text-sm text-ink-soft/70">Loading…</p>
        ) : loadFailed ? (
          <p className="text-sm text-red-700">Couldn&rsquo;t load replies. Please try again.</p>
        ) : comments.length === 0 ? (
          <p className="text-sm text-ink-soft/70">No replies yet.</p>
        ) : (
          comments.map((c) => (
            <div key={c.id} className="group flex items-start gap-2">
              {c.author_avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.author_avatar} alt="" className="mt-0.5 h-7 w-7 flex-none rounded-full object-cover" />
              ) : (
                <span className="mt-0.5 flex h-7 w-7 flex-none items-center justify-center rounded-full bg-brand/15 text-xs font-semibold text-brand-text">
                  {c.author_name.charAt(0).toUpperCase()}
                </span>
              )}
              <div className="min-w-0 flex-1">
                {editing === c.id ? (
                  <EditText
                    fields={[{ name: "body", label: "Your reply", value: c.body, max: 1000, required: true }]}
                    onSave={async (v) => {
                      const res = await updatePostComment(c.id, v.body);
                      if (!res.ok) return res.error ?? "Couldn’t save that change.";
                      setComments((cs) => cs.map((x) => (x.id === c.id ? { ...x, body: v.body } : x)));
                      return null;
                    }}
                    onClose={() => setEditing(null)}
                  />
                ) : (
                  <p className="text-sm text-ink">
                    <span className="font-semibold">{c.author_name}</span>{" "}
                    <span className="text-ink-soft/85">{c.body}</span>
                  </p>
                )}
              </div>
              {c.user_id === userId && editing !== c.id && (
                <EditButton what="reply" onClick={() => setEditing(c.id)} disabled={pending} />
              )}
              {c.user_id === userId && (
                <button
                  type="button"
                  onClick={() => remove(c.id)}
                  disabled={pending}
                  aria-label="Delete reply"
                  className="flex-none text-ink-soft/30 opacity-0 transition-opacity hover:text-red-600 group-hover:opacity-100 disabled:opacity-40"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              )}
            </div>
          ))
        )}
      </div>

      <div className="mt-3 flex items-center gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") submit();
          }}
          placeholder="Write a reply…"
          maxLength={1000}
          disabled={pending}
          className="w-full rounded-full border border-stone-2 px-4 py-2 text-sm outline-none focus:border-brand disabled:opacity-60"
        />
        <button
          type="button"
          onClick={submit}
          disabled={pending || !text.trim()}
          className="flex-none rounded-full bg-gradient-to-r from-brand-btn to-brand-btn-dark px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          Reply
        </button>
      </div>
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
    </div>
  );
}
