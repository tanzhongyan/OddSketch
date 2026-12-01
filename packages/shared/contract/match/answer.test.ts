import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { decideSubmit, type SubmitTurn } from "./answer";
import { applyTurnResult } from "./hearts";

const turn: SubmitTurn = {
  turnId: "t1",
  holderId: "a",
  classes: ["cat", "owl", "hat"],
  decided: false,
};
const submit = (
  over: Partial<{ from: string; turnId: string; label: string; confidence: number }>,
) => ({
  from: "a",
  turnId: "t1",
  label: "cat",
  confidence: 0.5,
  ...over,
});

describe("decideSubmit", () => {
  it("accepts a Class_List label from the Holder at any confidence, including 0", () => {
    expect(decideSubmit({ turn, tombstones: [] }, submit({ confidence: 0 }))).toEqual({
      kind: "accepted",
      label: "cat",
    });
  });

  it("rejects an off-theme or tombstoned label as off_theme", () => {
    expect(decideSubmit({ turn, tombstones: [] }, submit({ label: "banana" }))).toEqual({
      kind: "rejected",
      reason: "off_theme",
    });
    expect(decideSubmit({ turn, tombstones: ["cat"] }, submit({}))).toEqual({
      kind: "rejected",
      reason: "off_theme",
    });
  });

  it("ignores a submit from another player, for an old turn or a decided turn", () => {
    expect(decideSubmit({ turn, tombstones: [] }, submit({ from: "b" })).kind).toBe("ignored");
    expect(decideSubmit({ turn, tombstones: [] }, submit({ turnId: "t0" })).kind).toBe("ignored");
    expect(
      decideSubmit({ turn: { ...turn, decided: true }, tombstones: [] }, submit({})).kind,
    ).toBe("ignored");
    expect(decideSubmit({ turn: null, tombstones: [] }, submit({})).kind).toBe("ignored");
  });

  it("P1: tombstones stay distinct, each from its turn's list, and a tombstone is never accepted", () => {
    const label = fc.constantFrom("cat", "owl", "hat", "dog", "cup");
    fc.assert(
      fc.property(
        fc.array(
          fc.record({ classes: fc.uniqueArray(label, { minLength: 1 }), tries: fc.array(label) }),
          {
            maxLength: 12,
          },
        ),
        (turns) => {
          let tombstones: string[] = [];
          let holder = { hearts: 3, points: 0, answers: 0, out: false };
          turns.forEach(({ classes, tries }, i) => {
            const current = { turnId: `t${i}`, holderId: "a", classes, decided: false };
            for (const tried of tries) {
              const decision = decideSubmit(
                { turn: current, tombstones },
                { from: "a", turnId: current.turnId, label: tried },
              );
              if (decision.kind !== "accepted") continue;
              expect(tombstones).not.toContain(decision.label);
              expect(classes).toContain(decision.label);
              tombstones = [...tombstones, decision.label];
              holder = applyTurnResult(
                holder,
                { outcome: "confirmed", tier: 1 },
                {
                  healPoints: null,
                  maxLives: 3,
                },
              );
              current.decided = true;
            }
          });
          expect(new Set(tombstones).size).toBe(tombstones.length);
          expect(holder.answers).toBe(tombstones.length);
        },
      ),
    );
  });
});
