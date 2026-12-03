"use client";

import { useEffect, useRef } from "react";
import { BURST } from "../lib/pumpkin-motion";
import type { RoomSound } from "../lib/room-sound";

export interface PumpkinBurstProps {
  /** Turn sequence number; the burst plays once per value and its random spread follows it. */
  seq: number;
  /** Reduced motion shows the static "POP!" and plays nothing. */
  reducedMotion?: boolean;
  sound: RoomSound;
  /** Called once when the explosion has finished. Not called under reduced motion. */
  onDone?: () => void;
}

export interface BurstPiece {
  kind: "rind" | "seed";
  /** Where the piece flies to at its highest point, relative to the pumpkin centre, in viewBox units. */
  apex: readonly [number, number];
  /** Where it lands, relative to the pumpkin centre. */
  land: readonly [number, number];
  /** Spin in degrees over the flight. */
  spin: number;
  /** Time the piece lands, in ms from the burst start. */
  landAt: number;
}

// Small seeded generator, so one turn always gets the same spread (and stories and tests are stable).
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BURST_AT = BURST.windUpMs + BURST.freezeMs;

/** The spread of the pieces for one turn. Pure, so the timing can be checked without a browser. */
export function burstPlan(seq: number): BurstPiece[] {
  const rnd = mulberry32(seq);
  const range = (lo: number, hi: number) => lo + rnd() * (hi - lo);
  const pieces: BurstPiece[] = [];
  const add = (kind: BurstPiece["kind"], count: number) => {
    for (let i = 0; i < count; i++) {
      const apex = [range(-40, 40), range(-55, -30)] as const;
      const land = [apex[0] * 1.3 + range(-8, 8), range(28, 34)] as const;
      pieces.push({
        kind,
        apex,
        land,
        spin: range(-200, 200),
        landAt: BURST_AT + BURST.flyMs + BURST.fallMs,
      });
    }
  };
  add("rind", BURST.pieceCount);
  add("seed", BURST.seedCount);
  return pieces;
}

const RIND = "M-6 0Q0 -9 6 0Q0 3 -6 0Z";

/**
 * The pumpkin's explosion: wind-up, a white freeze, then the pumpkin hides and rind and seeds
 * fly out and land. Runs once and calls onDone; nothing keeps running after it. The layer is
 * pointer-events none, so it never blocks a tap.
 */
export function PumpkinBurst({ seq, reducedMotion = false, sound, onDone }: PumpkinBurstProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  });

  useEffect(() => {
    const root = rootRef.current;
    if (reducedMotion || !root) return;
    const anims: Animation[] = [];
    const timers: ReturnType<typeof setTimeout>[] = [];
    const animate = (el: Element | null, frames: Keyframe[], opts: KeyframeAnimationOptions) => {
      if (el) anims.push(el.animate(frames, { fill: "both", ...opts }));
    };
    const q = (sel: string) => root.querySelector(sel);
    const plan = burstPlan(seq);

    sound.fizz();
    // Wind-up: swell, lobes go red, stem sparks.
    animate(
      q("[data-pumpkin]"),
      [{ transform: "scale(1)" }, { transform: `scale(${BURST.swell})` }],
      { duration: BURST.windUpMs, easing: "ease-in" },
    );
    root.querySelectorAll("[data-lobe]").forEach((lobe) => {
      animate(lobe, [{ fill: "var(--pumpkin)" }, { fill: "var(--pumpkin-hot)" }], {
        duration: BURST.windUpMs,
        easing: "ease-in",
      });
      // Freeze: pure white for 70 ms. "forwards" so it does not show during the wind-up.
      animate(lobe, [{ fill: "white" }, { fill: "white" }], {
        duration: BURST.freezeMs,
        delay: BURST.windUpMs,
        fill: "forwards",
      });
    });
    root.querySelectorAll("[data-spark]").forEach((spark) => {
      animate(spark, [{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }], {
        duration: BURST.windUpMs,
      });
    });

    // Burst: the pumpkin hides, the box shakes, a star flashes, the stem flips away.
    animate(q("[data-pumpkin]"), [{ opacity: 1 }, { opacity: 0 }], {
      duration: 1,
      delay: BURST_AT,
    });
    animate(
      root,
      [
        { transform: "translate(0,0)" },
        { transform: "translate(3px,0)" },
        { transform: "translate(-3px,1px)" },
        { transform: "translate(2px,-1px)" },
        { transform: "translate(0,0)" },
      ],
      { duration: BURST.boxShakeMs, delay: BURST_AT },
    );
    animate(
      q("[data-star]"),
      [
        { opacity: 0, transform: "scale(0.3)" },
        { opacity: 1, transform: "scale(1.1)", offset: 0.3 },
        { opacity: 0, transform: "scale(1.4)" },
      ],
      { duration: BURST.starMs, delay: BURST_AT },
    );
    animate(
      q("[data-stem]"),
      [
        { opacity: 1, transform: "rotate(0deg)" },
        { opacity: 0, transform: "rotate(160deg)" },
      ],
      { duration: 300, delay: BURST_AT },
    );
    animate(
      q("[data-pop]"),
      [
        { opacity: 0, transform: "scale(0.4)" },
        { opacity: 1, transform: "scale(1)", offset: 0.15 },
        { opacity: 1 },
        { opacity: 0 },
      ],
      { duration: BURST.popLabelOutMs - BURST_AT, delay: BURST_AT },
    );
    timers.push(setTimeout(() => sound.boom(), BURST_AT));
    timers.push(setTimeout(() => sound.pop(), BURST_AT));

    // Pieces: fly up, fall, bounce once on landing, then fade out.
    plan.forEach((piece, i) => {
      const el = q(`[data-piece="${i}"]`);
      // Pieces start at the pumpkin centre (50, 55); the offsets below are added to it.
      const at = (x: number, y: number) => `translate(${50 + x}px,${55 + y}px)`;
      const [ax, ay] = piece.apex;
      const [lx, ly] = piece.land;
      animate(
        el,
        [
          { transform: `${at(0, 0)} rotate(0deg)` },
          { transform: `${at(ax, ay)} rotate(${piece.spin / 2}deg)` },
        ],
        { duration: BURST.flyMs, delay: BURST_AT, easing: "ease-out" },
      );
      animate(
        el,
        [
          { transform: `${at(ax, ay)} rotate(${piece.spin / 2}deg)` },
          { transform: `${at(lx, ly)} rotate(${piece.spin}deg)` },
        ],
        { duration: BURST.fallMs, delay: BURST_AT + BURST.flyMs, easing: "ease-in" },
      );
      animate(
        el,
        [{ transform: at(lx, ly) }, { transform: at(lx, ly - 4) }, { transform: at(lx, ly) }],
        { duration: 160, delay: piece.landAt },
      );
      animate(el, [{ opacity: 1 }, { opacity: 0 }], {
        duration: BURST.fadeAfterLandMs,
        delay: piece.landAt,
      });
      if (i % 3 === 2) timers.push(setTimeout(() => sound.patter(), piece.landAt));
    });

    const endMs = BURST_AT + BURST.flyMs + BURST.fallMs + BURST.fadeAfterLandMs;
    timers.push(setTimeout(() => doneRef.current?.(), endMs));

    return () => {
      for (const t of timers) clearTimeout(t);
      for (const a of anims) a.cancel();
    };
  }, [seq, reducedMotion, sound]);

  const pieces = burstPlan(seq);
  return (
    <div
      ref={rootRef}
      data-pumpkin-burst
      className="pointer-events-none absolute inset-0 overflow-visible"
    >
      <svg
        viewBox="0 0 100 100"
        className="size-full overflow-visible text-border"
        aria-hidden="true"
      >
        {reducedMotion
          ? null
          : pieces.map((piece, i) => (
              <g key={piece.apex.join(",")} data-piece={i}>
                {piece.kind === "rind" ? (
                  <path
                    d={RIND}
                    style={{ fill: "var(--pumpkin)" }}
                    stroke="currentColor"
                    strokeWidth="1.5"
                  />
                ) : (
                  <ellipse
                    rx="1.6"
                    ry="2.6"
                    className="fill-card"
                    stroke="currentColor"
                    strokeWidth="1"
                  />
                )}
              </g>
            ))}
        <g data-pumpkin style={{ transformOrigin: "50px 55px", transformBox: "view-box" }}>
          <path
            data-stem
            d="M50 24q-2-9 5-13"
            fill="none"
            className="stroke-house-green"
            strokeWidth="5"
            strokeLinecap="round"
            style={{ transformOrigin: "50px 24px", transformBox: "view-box" }}
          />
          <g data-spark fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M46 10l-4-4M55 9l3-4M50 6v-4" />
          </g>
          <ellipse
            data-lobe
            cx="30"
            cy="56"
            rx="19"
            ry="30"
            stroke="currentColor"
            strokeWidth="4"
            style={{ fill: "var(--pumpkin)" }}
          />
          <ellipse
            data-lobe
            cx="70"
            cy="56"
            rx="19"
            ry="30"
            stroke="currentColor"
            strokeWidth="4"
            style={{ fill: "var(--pumpkin)" }}
          />
          <ellipse
            data-lobe
            cx="50"
            cy="55"
            rx="23"
            ry="34"
            stroke="currentColor"
            strokeWidth="4"
            style={{ fill: "var(--pumpkin)" }}
          />
        </g>
        {reducedMotion ? null : (
          <path
            data-star
            d="M50 30l5 12 12 2-9 8 3 12-11-6-11 6 3-12-9-8 12-2z"
            className="fill-house-lemon"
            stroke="currentColor"
            strokeWidth="2"
            style={{ opacity: 0, transformOrigin: "50px 40px", transformBox: "view-box" }}
          />
        )}
      </svg>
      <span
        data-pop
        className="absolute -top-2 left-1/2 -translate-x-1/2 font-heading text-4xl text-pumpkin-ink"
        style={reducedMotion ? undefined : { opacity: 0 }}
      >
        POP!
      </span>
    </div>
  );
}
