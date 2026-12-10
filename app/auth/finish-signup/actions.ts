"use server";

import { redirect } from "next/navigation";
import type { EmailOtpType } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { checkReminderLink, type ReminderUser } from "@/lib/confirm-reminder";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function back(state: string): never {
  redirect(`/auth/finish-signup?state=${state}`);
}

/**
 * The reminder's "Confirm my email" button. Checks the nonce against the
 * account, mints a fresh one-time link server-side and verifies it right
 * away, which confirms the email and signs the person in.
 */
export async function finishSignup(form: FormData) {
  const u = String(form.get("u") ?? "");
  const n = String(form.get("n") ?? "");
  if (!UUID.test(u)) back("invalid");

  const admin = supabaseAdmin();
  if (!admin) back("failed");

  const { data, error } = await admin.auth.admin.getUserById(u);
  if (error || !data?.user) back("invalid");
  const user = data.user as unknown as ReminderUser;

  const check = checkReminderLink(user, n, Date.now());
  if (check !== "ok") back(check);

  const link = await admin.auth.admin.generateLink({ type: "magiclink", email: user.email as string });
  const tokenHash = link.data?.properties?.hashed_token;
  if (link.error || !tokenHash) {
    console.error("finish-signup: generateLink failed:", link.error?.message);
    back("failed");
  }

  const supabase = await supabaseServer();
  const type = (link.data.properties.verification_type || "magiclink") as EmailOtpType;
  const verify = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (verify.error) {
    console.error("finish-signup: verify failed:", verify.error.message);
    back("failed");
  }

  redirect("/onboarding");
}
