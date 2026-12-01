/** The undecided turn a submit is judged against. */
export interface SubmitTurn {
  turnId: string;
  holderId: string;
  classes: readonly string[];
  decided: boolean;
}

export type SubmitDecision =
  | { kind: "accepted"; label: string }
  | { kind: "rejected"; reason: "off_theme" }
  | { kind: "ignored" };

/**
 * Judges a `submit`. A submit from someone other than the Holder, for another turn id or for a
 * decided turn is ignored. A label outside the Class_List or already a Tombstone is rejected as
 * `off_theme`. The reported confidence is never read.
 */
export function decideSubmit(
  state: { turn: SubmitTurn | null; tombstones: readonly string[] },
  submit: { from: string; turnId: string; label: string },
): SubmitDecision {
  const { turn } = state;
  if (!turn || turn.decided || turn.turnId !== submit.turnId || turn.holderId !== submit.from) {
    return { kind: "ignored" };
  }
  if (!turn.classes.includes(submit.label) || state.tombstones.includes(submit.label)) {
    return { kind: "rejected", reason: "off_theme" };
  }
  return { kind: "accepted", label: submit.label };
}
