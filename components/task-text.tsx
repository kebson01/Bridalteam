"use client";

import { useState } from "react";
import EditText, { EditButton } from "@/components/edit-text";
import { updateTask } from "@/app/w/[id]/actions";

/** A task's wording and due date on the checklist, editable in place. */
export default function TaskText({
  task,
  weddingId,
  due,
}: {
  task: { id: string; title: string; due_date: string | null; completed_at: string | null };
  weddingId: string;
  due: { text: string; tone: string } | null;
}) {
  const [editing, setEditing] = useState(false);

  if (editing) {
    return (
      <div className="min-w-0 flex-1">
        <EditText
          fields={[
            { name: "title", label: "Task", value: task.title, max: 300, required: true },
            { name: "due_date", label: "Due date", value: task.due_date ?? "", type: "date" },
          ]}
          onSave={async (v) => (await updateTask(weddingId, task.id, v.title, v.due_date)).error ?? null}
          onClose={() => setEditing(false)}
        />
      </div>
    );
  }

  return (
    <>
      <span className={`flex-1 text-sm ${task.completed_at ? "text-ink-soft/50 line-through" : "text-ink"}`}>
        {task.title}
      </span>
      {due && <span className={`text-xs ${due.tone}`}>{due.text}</span>}
      <EditButton what={`"${task.title}"`} onClick={() => setEditing(true)} />
    </>
  );
}
