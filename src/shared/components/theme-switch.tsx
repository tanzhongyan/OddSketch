"use client";

import { Contrast, type LucideIcon, Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { focusOutline } from "~/shared/components/crayon/focus";
import { RadioGroup, RadioGroupSegment } from "~/shared/components/ui/radio-group";
import { cn } from "~/shared/lib/utils";
import { type ThemeChoice, useThemeChoice } from "./theme-choice";

const subscribeNever = () => () => {};

const options: { value: ThemeChoice; label: string; icon: LucideIcon }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "auto", label: "Auto", icon: Contrast },
  { value: "dark", label: "Dark", icon: Moon },
];

/** The Light, Auto and Dark segment. Labels show from 1180 px, or always when `labelled`. */
export function ThemeSwitch({
  className,
  labelled = false,
}: {
  className?: string;
  labelled?: boolean;
}) {
  const { choice, setChoice } = useThemeChoice();
  // The stored choice is only known in the browser, so the server render checks nothing.
  const hydrated = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );

  return (
    <RadioGroup
      aria-label="Theme"
      value={hydrated ? choice : null}
      onValueChange={(value) => setChoice(value as ThemeChoice)}
      className={cn(
        "inline-flex w-auto gap-0 overflow-hidden rounded-[20px_6px_18px_8px/8px_18px_6px_20px] border-3 border-border bg-card shadow-[3px_3px_0_var(--color-shadow)]",
        className,
      )}
    >
      {options.map(({ value, label, icon: Icon }) => (
        <RadioGroupSegment
          key={value}
          value={value}
          className={cn(
            "inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1 px-0 text-[13px] font-bold text-foreground min-[1180px]:px-2",
            labelled && "gap-1.5 px-2.5 text-sm",
            "data-checked:bg-brand-purple data-checked:text-brand-purple-foreground",
            focusOutline,
            "focus-visible:-outline-offset-4",
          )}
        >
          <Icon aria-hidden="true" className="size-[18px] shrink-0" strokeWidth={2.2} />
          <span className={cn(!labelled && "max-[1179px]:sr-only")}>{label}</span>
        </RadioGroupSegment>
      ))}
    </RadioGroup>
  );
}
