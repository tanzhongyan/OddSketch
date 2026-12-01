"use client";

import { type LucideIcon, Pencil, ShoppingBag, Shovel, User, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { focusOutline } from "~/shared/components/crayon/focus";
import type { PrimaryNavLink } from "~/shared/config/site";
import { cn } from "~/shared/lib/utils";

const ICONS: Record<PrimaryNavLink["key"], LucideIcon> = {
  daily: Shovel,
  draw: Pencil,
  multiplayer: Users,
  shop: ShoppingBag,
  profile: User,
};

/** The underline under the current top tab: the mode colour, purple for the rest. */
const UNDERLINE: Record<PrimaryNavLink["key"], string> = {
  daily: "after:bg-mode-daily",
  draw: "after:bg-mode-draw",
  multiplayer: "after:bg-brand-purple",
  shop: "after:bg-brand-purple",
  profile: "after:bg-brand-purple",
};

/** The icon chip of the current phone tab: the mode fill, yellow for the rest. */
const CHIP: Record<PrimaryNavLink["key"], string> = {
  daily: "bg-mode-daily text-mode-daily-ink",
  draw: "bg-mode-draw text-mode-draw-ink",
  multiplayer: "bg-mode-multiplayer text-mode-multiplayer-ink",
  shop: "bg-primary text-primary-foreground",
  profile: "bg-primary text-primary-foreground",
};

function useIsActive() {
  const pathname = usePathname();
  return (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
}

/** The brand link; on the home page it wears the purple underline of the current tab. */
export function BrandLink({ name }: { name: string }) {
  const isActive = useIsActive();
  const home = isActive("/");
  return (
    <Link
      href="/"
      aria-label={`${name} home`}
      aria-current={home ? "page" : undefined}
      className={cn(
        "relative isolate inline-flex min-h-11 shrink-0 items-center px-1 py-1.5 font-heading text-[30px] leading-none whitespace-nowrap text-foreground min-[700px]:text-4xl",
        "after:absolute after:inset-x-0.5 after:bottom-0.5 after:-z-10 after:h-[7px] after:-rotate-1 after:rounded-[6px_2px_8px_3px] after:bg-primary after:content-['']",
        "aria-[current=page]:after:h-2 aria-[current=page]:after:bg-brand-purple",
        focusOutline,
      )}
    >
      {name}
    </Link>
  );
}

/**
 * The top tabs: an icon over the short label from 700 px, then brush lettering with the icon
 * beside it from 1180 px. Each wears a crayon underline when current.
 */
export function NavLinks({ items }: { items: PrimaryNavLink[] }) {
  const isActive = useIsActive();
  return (
    <nav
      aria-label="Main"
      className="hidden items-center gap-2 min-[700px]:ml-3 min-[700px]:flex min-[1180px]:gap-1"
    >
      {items.map((item) => {
        const Icon = ICONS[item.key];
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive(item.href) ? "page" : undefined}
            className={cn(
              "relative isolate inline-flex h-[52px] w-16 flex-col items-center justify-center gap-0.5 text-[13px] leading-none font-bold text-foreground transition-transform duration-100",
              "min-[1180px]:h-auto min-[1180px]:min-h-11 min-[1180px]:w-auto min-[1180px]:flex-row min-[1180px]:gap-1.5 min-[1180px]:px-3 min-[1180px]:font-heading min-[1440px]:px-3.5 min-[1180px]:text-[26px] min-[1180px]:font-normal",
              "hover:-translate-y-0.5 hover:-rotate-2 motion-reduce:transition-none motion-reduce:hover:translate-none motion-reduce:hover:rotate-none",
              "aria-[current=page]:after:absolute aria-[current=page]:after:-z-10 aria-[current=page]:after:rounded-[8px_3px_9px_4px] aria-[current=page]:after:content-['']",
              "aria-[current=page]:after:inset-x-3 aria-[current=page]:after:top-[26px] aria-[current=page]:after:h-1.5",
              "min-[1180px]:aria-[current=page]:after:inset-x-2.5 min-[1180px]:aria-[current=page]:after:top-auto min-[1180px]:aria-[current=page]:after:bottom-1 min-[1180px]:aria-[current=page]:after:h-2",
              UNDERLINE[item.key],
              focusOutline,
            )}
          >
            <Icon aria-hidden="true" className="size-6 shrink-0" strokeWidth={2.2} />
            <span className="min-[1180px]:hidden">{item.short}</span>
            <span className="hidden min-[1180px]:inline">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** The bottom tab bar on phones: five icon and label tabs. */
export function TabBar({ items }: { items: PrimaryNavLink[] }) {
  const isActive = useIsActive();
  return (
    <nav
      aria-label="Tabs"
      className="sticky bottom-0 z-40 grid h-[68px] shrink-0 grid-cols-5 border-t-3 border-border bg-card pb-[env(safe-area-inset-bottom)] min-[700px]:hidden"
    >
      {items.map((item) => {
        const Icon = ICONS[item.key];
        const active = isActive(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-11 flex-col items-center justify-center gap-px text-xs font-bold text-foreground aria-[current=page]:text-brand-purple-ink",
              focusOutline,
            )}
          >
            <Icon
              aria-hidden="true"
              strokeWidth={2.2}
              className={cn("size-[26px] rounded-xl p-px", active && CHIP[item.key])}
            />
            {item.short}
          </Link>
        );
      })}
    </nav>
  );
}
