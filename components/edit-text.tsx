"use client";

import { useId, useState, useTransition } from "react";

export type EditField = {
  name: string;
  label: string;
  value: string;
  max?: number;
  required?: boolean;
  multiline?: boolean;
  type?: "text" | "date";
};

const INPUT =
  "w-full rounded-lg border border-stone-2 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand disabled:opacity-60";

/**
 * The inline editor behind every "Edit" button for text people have written:
 * their own tasks, comments, posts, photo titles and so on.
 *
 * `onSave` gets the trimmed values and returns an error to show, or null once
 * saved. Saving with nothing changed just closes. Mount it only while editing,
 * so each edit starts from the current text.
 */
export default function EditText({
  fields,
  onSave,
  onClose,
}: {
  fields: EditField[];
  onSave: (values: Record<string, string>) => Promise<string | null>;
  onClose: () => void;
}) {
  const id = useId();
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.name, f.value])),
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();

  const missing = fields.some((f) => f.required && !values[f.name].trim());

  function save() {
    if (missing || saving) return;
    const next = Object.fromEntries(fields.map((f) => [f.name, values[f.name].trim()]));
    if (fields.every((f) => next[f.name] === f.value.trim())) return onClose();
    setError(null);
    start(async () => {
      try {
        const failed = await onSave(next);
        if (failed) setError(failed);
        else onClose();
      } catch {
        setError("Couldn’t save that change. Please try again.");
      }
    });
  }

  return (
    <form
      className="w-full min-w-0 space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || saving) return;
        // Only close the editor, not a dialog it may be sitting in.
        e.stopPropagation();
        onClose();
      }}
    >
      {fields.map((f, i) => {
        const shared = {
          id: `${id}-${f.name}`,
          value: values[f.name],
          maxLength: f.max,
          disabled: saving,
          autoFocus: i === 0,
          className: INPUT,
          onChange: (e: { target: { value: string } }) =>
            setValues((v) => ({ ...v, [f.name]: e.target.value })),
        };
        return (
          <div key={f.name}>
            <label
              htmlFor={shared.id}
              className={fields.length > 1 ? "mb-1 block text-xs font-medium text-ink-soft" : "sr-only"}
            >
              {f.label}
            </label>
            {f.multiline ? <textarea rows={3} {...shared} /> : <input type={f.type ?? "text"} {...shared} />}
          </div>
        );
      })}
      {error && (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={saving || missing}
          className="rounded-full bg-brand-btn px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
        >
          {saving ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          className="rounded-full border border-stone-2 px-4 py-1.5 text-xs text-ink-soft hover:border-brand disabled:opacity-60"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

/** The "Edit" link that opens an EditText. `what` names the item for screen readers. */
export function EditButton({
  what,
  onClick,
  disabled,
}: {
  what: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={`Edit ${what}`}
      className="flex-none text-xs font-semibold text-brand-text hover:underline disabled:opacity-40"
    >
      Edit
    </button>
  );
}
