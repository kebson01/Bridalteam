"use server";

import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { failWith } from "@/lib/flash";
import { PLAN_TEMPLATE } from "@/lib/plan-template";

/** Tasks show on the checklist and, as "next up", on the overview. */
function refreshPlan(weddingId: string) {
  revalidatePath(`/w/${weddingId}`);
  revalidatePath(`/w/${weddingId}/checklist`);
}

/**
 * Fills an empty wedding with the expert starter plan (milestones, deliverables,
 * tasks and tips), with deadlines computed from the couple's date. The RPC
 * refuses to seed over an existing plan, so this is safe to call more than once.
 */
export async function seedExpertPlan(formData: FormData) {
  const weddingId = String(formData.get("wedding_id") ?? "");
  if (!weddingId) return;

  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("seed_wedding_plan", {
    p_wedding_id: weddingId,
    p_template: PLAN_TEMPLATE,
  });

  if (error) failWith(`/w/${weddingId}/checklist`, "Couldn’t build your checklist. Please try again.", error);
  refreshPlan(weddingId);
}

/**
 * Task mutations for a wedding workspace.
 *
 * None of these check permissions in application code — RLS does it. An update
 * the user isn't allowed to make simply matches zero rows, and an insert is
 * rejected outright. That keeps one enforcement point rather than two that can
 * drift apart.
 */

export async function toggleTask(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const weddingId = String(formData.get("wedding_id") ?? "");
  const completed = formData.get("completed") === "true";
  if (!id || !weddingId) return;

  const supabase = await supabaseServer();
  const { error } = await supabase
    .from("tasks")
    .update({ completed_at: completed ? null : new Date().toISOString() })
    .eq("id", id);

  if (error) failWith(`/w/${weddingId}/checklist`, "Couldn’t update that task. Please try again.", error);
  refreshPlan(weddingId);
}

export async function addTask(formData: FormData) {
  const weddingId = String(formData.get("wedding_id") ?? "");
  const title = String(formData.get("title") ?? "").trim().slice(0, 300);
  const dueDate = String(formData.get("due_date") ?? "").trim();
  if (!weddingId || !title) return;

  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Append to the end of the list.
  const { data: last } = await supabase
    .from("tasks")
    .select("position")
    .eq("wedding_id", weddingId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { error } = await supabase.from("tasks").insert({
    wedding_id: weddingId,
    title,
    due_date: dueDate || null,
    created_by: user?.id ?? null,
    position: (last?.position ?? 0) + 1,
  });

  if (error) failWith(`/w/${weddingId}/checklist`, "Couldn’t add that task. Please try again.", error);
  refreshPlan(weddingId);
}

/** Rewords a task or moves its due date. */
export async function updateTask(
  weddingId: string,
  id: string,
  title: string,
  dueDate: string,
): Promise<{ ok: boolean; error?: string }> {
  const clean = title.trim().slice(0, 300);
  if (!clean) return { ok: false, error: "Give the task a name." };
  if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return { ok: false, error: "That date doesn’t look right." };

  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("tasks").update({ title: clean, due_date: dueDate || null }).eq("id", id).select("id");
  // No row back means RLS refused it, which isn't an error on its own.
  if (error || !data?.length) {
    if (error) console.error("updateTask failed:", error.code, error.message);
    return { ok: false, error: "Couldn’t save that change. Please try again." };
  }
  refreshPlan(weddingId);
  return { ok: true };
}

export async function deleteTask(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const weddingId = String(formData.get("wedding_id") ?? "");
  if (!id || !weddingId) return;

  // Soft delete — the task moves to "Recently deleted" and can be restored, so
  // an accidental tap isn't permanent.
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from("tasks")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id);

  if (error) failWith(`/w/${weddingId}/checklist`, "Couldn’t delete that task. Please try again.", error);
  refreshPlan(weddingId);
}

/** Brings a soft-deleted task back into the checklist. */
export async function restoreTask(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const weddingId = String(formData.get("wedding_id") ?? "");
  if (!id || !weddingId) return;

  const supabase = await supabaseServer();
  const { error } = await supabase.from("tasks").update({ deleted_at: null }).eq("id", id);
  if (error) failWith(`/w/${weddingId}/checklist`, "Couldn’t restore that task. Please try again.", error);
  refreshPlan(weddingId);
}

/** Permanently removes a task (only offered from the "Recently deleted" view). */
export async function purgeTask(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const weddingId = String(formData.get("wedding_id") ?? "");
  if (!id || !weddingId) return;

  const supabase = await supabaseServer();
  // Guard with a not-null on deleted_at so this can never hit a live task.
  const { error } = await supabase
    .from("tasks")
    .delete()
    .eq("id", id)
    .not("deleted_at", "is", null);
  if (error) failWith(`/w/${weddingId}/checklist`, "Couldn’t remove that task for good. Please try again.", error);
  refreshPlan(weddingId);
}
