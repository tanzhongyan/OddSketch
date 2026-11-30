"use client";

import { useId } from "react";
import { RadioGroup, RadioGroupItem } from "~/shared/components/ui/radio-group";
import { type ThemeChoice, useThemeChoice } from "./theme-choice";

const options: { value: ThemeChoice; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "auto", label: "Auto" },
];

export function ThemeSwitch() {
  const { choice, setChoice } = useThemeChoice();
  const labelId = useId();

  return (
    <div className="flex flex-col gap-2">
      <span id={labelId} className="text-sm font-medium">
        Theme
      </span>
      <RadioGroup
        aria-labelledby={labelId}
        value={choice}
        onValueChange={(value) => setChoice(value as ThemeChoice)}
        className="flex gap-1"
      >
        {options.map((option) => (
          // biome-ignore lint/a11y/noLabelWithoutControl: the Base UI radio renders its control inside the label.
          <label
            key={option.value}
            className="flex min-h-11 flex-1 cursor-pointer items-center gap-2 rounded-md px-2 hover:bg-accent"
          >
            <RadioGroupItem value={option.value} />
            {option.label}
          </label>
        ))}
      </RadioGroup>
    </div>
  );
}
