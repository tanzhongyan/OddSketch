"use client";

import { PortsProvider } from "../ports-provider";
import { useBalance } from "../use-shop";

function Pill() {
  const { data, isError } = useBalance();
  // Hidden on error: the balance read fails while the shop flag is off.
  if (isError) return null;
  return (
    <p
      title="Points redeem cosmetics and power-ups"
      className="m-0 inline-flex min-h-9 items-center gap-1.5 rounded-[18px_24px_16px_22px/22px_16px_24px_18px] border-3 border-border bg-card px-3 py-1 font-pixel text-lg text-card-foreground shadow-[4px_5px_0_var(--color-shadow)]"
    >
      <span className="sr-only">Points:</span>
      <b className="font-semibold">{data === undefined ? "..." : data.toLocaleString("en")}</b>
      <span>pts</span>
    </p>
  );
}

/** The points sticker in the top bar. */
export function PointsPill() {
  return (
    <PortsProvider>
      <Pill />
    </PortsProvider>
  );
}
