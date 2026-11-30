import type * as React from "react";
import { site } from "~/shared/config/site";
import { BrandLink, NavLinks } from "./nav-links";
import { ThemeSwitch } from "./theme-switch";

/**
 * The top row on the paper: wordmark, icon tabs, the points pill and the theme segment.
 * Phones keep the wordmark and theme here; the tabs move to the bottom tab bar.
 */
export function SiteHeader({ points }: { points?: React.ReactNode }) {
  return (
    <header className="relative z-30 flex h-14 shrink-0 items-center gap-2 px-3 min-[700px]:h-16 min-[700px]:gap-3.5 min-[700px]:px-6">
      <BrandLink name={site.name} />
      <NavLinks items={site.nav.primary} />
      <span className="flex-1" />
      {points ? <div className="hidden min-[700px]:block">{points}</div> : null}
      <ThemeSwitch />
    </header>
  );
}
