import type * as React from "react";
import { site } from "~/shared/config/site";
import { BrandLink, NavLinks } from "./nav-links";
import { ThemeSwitch } from "./theme-switch";

/**
 * The top row on the paper: wordmark, tabs, the points pill, the theme segment and the account
 * button at the right end. Narrower screens move the points and the theme into the account menu.
 */
export function SiteHeader({
  points,
  account,
}: {
  points?: React.ReactNode;
  account: React.ReactNode;
}) {
  return (
    <header className="relative z-30 flex h-14 shrink-0 items-center gap-2 px-3 min-[700px]:h-16 min-[700px]:gap-3 min-[700px]:px-6 min-[1180px]:gap-3.5">
      <BrandLink name={site.name} />
      <NavLinks items={site.nav.primary} />
      <span className="flex-1" />
      {points ? <div className="hidden shrink-0 min-[1440px]:block">{points}</div> : null}
      <ThemeSwitch className="hidden shrink-0 min-[1180px]:inline-flex" />
      {account}
    </header>
  );
}
