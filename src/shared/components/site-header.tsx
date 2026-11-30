import { Settings } from "lucide-react";
import Link from "next/link";
import { Button } from "~/shared/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "~/shared/components/ui/popover";
import { site } from "~/shared/config/site";
import { NavLinks } from "./nav-links";
import { ThemeSwitch } from "./theme-switch";

export function SiteHeader() {
  return (
    <header className="border-b">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4">
        <Link href="/" className="font-heading text-2xl leading-none tracking-tight">
          {site.name}
        </Link>
        <div className="hidden items-center gap-2 md:flex">
          <NavLinks items={site.nav.primary} />
        </div>
        <Popover>
          <PopoverTrigger
            render={
              <Button variant="ghost" size="icon-lg" aria-label="Settings">
                <Settings />
              </Button>
            }
          />
          <PopoverContent align="end" className="w-64">
            <PopoverTitle className="sr-only">Settings</PopoverTitle>
            <ThemeSwitch />
          </PopoverContent>
        </Popover>
      </div>
      <div className="mx-auto max-w-5xl px-4 pb-2 md:hidden">
        <NavLinks items={site.nav.primary} />
      </div>
    </header>
  );
}
