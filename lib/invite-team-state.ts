import type { InviteOutcome } from "@/lib/invites";

/**
 * The state of the onboarding invite form (components/onboarding-invites.tsx),
 * kept out of app/onboarding/invite/actions.ts on purpose. That file is
 * "use server", and only its async functions reach the browser: a plain object
 * exported from it arrives in a client component as undefined, which crashed
 * /onboarding/invite for every signed-in couple.
 */
export type InviteTeamState = {
  /** A problem with the submission as a whole, not with one row. */
  error: string | null;
  /** Per-person results, in the order submitted. Empty until something is sent. */
  outcomes: InviteOutcome[];
  /** True once a submit has been processed, even if every row was blank. */
  submitted: boolean;
};

export const EMPTY_INVITE_TEAM_STATE: InviteTeamState = {
  error: null,
  outcomes: [],
  submitted: false,
};
