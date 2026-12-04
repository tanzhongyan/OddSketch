"use client";

import { useEffect, useRef } from "react";
import { BURST, BURST_AT_MS, BURST_END_MS } from "../lib/pumpkin-motion";
import type { RoomSound } from "../lib/room-sound";

export interface PumpkinBurstProps {
  /** Turn sequence number; the burst plays once per value and its random spread follows it. */
  seq: number;
  /** Size the pumpkin had when the fuse ran out, so the burst starts where the balloon was. */
  startScale?: number;
  /** Reduced motion shows the static "POP!" and plays nothing. */
  reducedMotion?: boolean;
  sound: RoomSound;
  /** Called once when the explosion has finished. Not called under reduced motion. */
  onDone?: () => void;
}

export interface BurstPiece {
  kind: "rind" | "seed";
  /** Where the piece is halfway through its flight, relative to the pumpkin centre, in viewBox units. */
  apex: readonly [number, number];
  /** Where it ends, relative to the pumpkin centre. */
  land: readonly [number, number];
  /** Spin in degrees over the flight. */
  spin: number;
  /** Time the piece has faded out, in ms from the burst start. */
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

/** The spread of the pieces for one turn: chunks fly out all round, pulled down a little. Pure. */
export function burstPlan(seq: number): BurstPiece[] {
  const rnd = mulberry32(seq);
  const range = (lo: number, hi: number) => lo + rnd() * (hi - lo);
  const pieces: BurstPiece[] = [];
  const add = (kind: BurstPiece["kind"], count: number, reach: [number, number]) => {
    for (let i = 0; i < count; i++) {
      const angle = ((i + range(0.15, 0.85)) / count) * Math.PI * 2;
      const distance = range(reach[0], reach[1]);
      const dx = Math.cos(angle) * distance;
      const dy = Math.sin(angle) * distance;
      const land = [dx, Math.min(40, dy + 10)] as const;
      pieces.push({
        kind,
        apex: [dx * 0.7, dy * 0.7 - 6],
        land,
        spin: range(-260, 260),
        landAt: BURST_AT_MS + BURST.flyMs,
      });
    }
  };
  add("rind", BURST.pieceCount, [34, 48]);
  add("seed", BURST.seedCount, [22, 40]);
  return pieces;
}

/** A pumpkin wedge: rounded outer rind, ribbed inside. */
const CHUNK = "M-9 -4Q0 -12 9 -4L5 6Q0 3 -5 6Z";

/**
 * The pumpkin's explosion: a quick swell, then a warm flash and a ring, and rind chunks and seeds
 * fly out and fade. Runs once in under 900 ms and calls onDone; nothing keeps running after it.
 * The layer is pointer-events none, so it never blocks a tap.
 */
export function PumpkinBurst({
  seq,
  startScale = 1,
  reducedMotion = false,
  sound,
  onDone,
}: PumpkinBurstProps) {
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
    // Swell: the pumpkin puffs up and its lobes go hot.
    animate(
      q("[data-pumpkin]"),
      [
        { transform: "scale(1)", opacity: 1 },
        { transform: `scale(${BURST.swell})`, opacity: 1, offset: 0.99 },
        { transform: `scale(${BURST.swell})`, opacity: 0 },
      ],
      { duration: BURST.windUpMs, easing: "cubic-bezier(.5,0,.9,.5)" },
    );
    root.querySelectorAll("[data-lobe]").forEach((lobe) => {
      animate(lobe, [{ fill: "var(--pumpkin)" }, { fill: "var(--pumpkin-hot)" }], {
        duration: BURST.windUpMs,
        easing: "ease-in",
      });
    });

    // Burst: a warm flash and a ring, a short shake, the stem spins away.
    animate(
      q("[data-flash]"),
      [
        { opacity: 0.95, transform: "scale(0.5)" },
        { opacity: 0, transform: "scale(1.35)" },
      ],
      { duration: BURST.flashMs, delay: BURST_AT_MS, easing: "ease-out" },
    );
    animate(
      q("[data-ring]"),
      [
        { opacity: 1, transform: "scale(0.6)" },
        { opacity: 0, transform: "scale(1.6)" },
      ],
      { duration: BURST.flashMs + 80, delay: BURST_AT_MS, easing: "ease-out" },
    );
    animate(
      root,
      [
        { transform: "translate(0,0)" },
        { transform: "translate(4px,-1px)" },
        { transform: "translate(-3px,2px)" },
        { transform: "translate(2px,-1px)" },
        { transform: "translate(0,0)" },
      ],
      { duration: BURST.boxShakeMs, delay: BURST_AT_MS },
    );
    animate(
      q("[data-stem]"),
      [
        { opacity: 1, transform: "translate(0,0) rotate(0deg)" },
        { opacity: 0, transform: "translate(14px,-26px) rotate(220deg)" },
      ],
      { duration: BURST.flyMs, delay: BURST_AT_MS, easing: "cubic-bezier(.2,.7,.4,1)" },
    );
    animate(
      q("[data-pop]"),
      [
        { opacity: 0, transform: "scale(0.4)" },
        { opacity: 1, transform: "scale(1.12)", offset: 0.2 },
        { opacity: 1, transform: "scale(1)", offset: 0.7 },
        { opacity: 0, transform: "scale(1)" },
      ],
      { duration: BURST_END_MS - BURST_AT_MS, delay: BURST_AT_MS },
    );
    timers.push(setTimeout(() => sound.boom(), BURST_AT_MS));
    timers.push(setTimeout(() => sound.pop(), BURST_AT_MS));

    // Pieces: shoot out fast, slow down and drop a little, fading at the end.
    plan.forEach((piece, i) => {
      const el = q(`[data-piece="${i}"]`);
      // Pieces start at the pumpkin centre (50, 55); the offsets below are added to it.
      const at = (x: number, y: number) => `translate(${50 + x}px,${55 + y}px)`;
      const [ax, ay] = piece.apex;
      const [lx, ly] = piece.land;
      animate(
        el,
        [
          { transform: `${at(0, 0)} rotate(0deg) scale(0.6)` },
          { transform: `${at(ax, ay)} rotate(${piece.spin * 0.6}deg) scale(1)`, offset: 0.45 },
          { transform: `${at(lx, ly)} rotate(${piece.spin}deg) scale(0.9)` },
        ],
        { duration: BURST.flyMs, delay: BURST_AT_MS, easing: "cubic-bezier(.15,.8,.35,1)" },
      );
      animate(
        el,
        [{ opacity: 1 }, { opacity: 1, offset: 1 - BURST.fadeMs / BURST.flyMs }, { opacity: 0 }],
        { duration: BURST.flyMs, delay: BURST_AT_MS, fill: "forwards" },
      );
      if (i % 4 === 3) timers.push(setTimeout(() => sound.patter(), piece.landAt - 120));
    });

    timers.push(setTimeout(() => doneRef.current?.(), BURST_END_MS));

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
        style={startScale === 1 ? undefined : { scale: startScale }}
        aria-hidden="true"
      >
        {reducedMotion ? null : (
          <>
            <circle
              data-flash
              cx="50"
              cy="55"
              r="44"
              className="fill-house-lemon"
              style={{ opacity: 0, transformOrigin: "50px 55px", transformBox: "view-box" }}
            />
            <circle
              data-ring
              cx="50"
              cy="55"
              r="34"
              fill="none"
              className="stroke-pumpkin-hot"
              strokeWidth="3"
              style={{ opacity: 0, transformOrigin: "50px 55px", transformBox: "view-box" }}
            />
          </>
        )}
        <g data-pumpkin style={{ transformOrigin: "50px 55px", transformBox: "view-box" }}>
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
        <path
          data-stem
          d="M50 24q-2-9 5-13"
          fill="none"
          className="stroke-house-green"
          strokeWidth="5"
          strokeLinecap="round"
          style={{ transformOrigin: "50px 24px", transformBox: "view-box" }}
        />
        {reducedMotion
          ? null
          : pieces.map((piece, i) => (
              <g key={piece.apex.join(",")} data-piece={i} style={{ opacity: 0 }}>
                {piece.kind === "rind" ? (
                  <path
                    d={CHUNK}
                    style={{ fill: "var(--pumpkin)" }}
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  />
                ) : (
                  <ellipse
                    rx="1.8"
                    ry="2.8"
                    className="fill-card"
                    stroke="currentColor"
                    strokeWidth="1"
                  />
                )}
              </g>
            ))}
      </svg>
      <span
        data-pop
        className="absolute top-2 left-1/2 -translate-x-1/2 font-heading text-6xl text-pumpkin-ink"
        style={reducedMotion ? undefined : { opacity: 0 }}
      >
        POP!
      </span>
    </div>
  );
}
