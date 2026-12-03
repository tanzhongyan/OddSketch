"use client";

import { Volume2, VolumeX } from "lucide-react";
import { Button } from "~/shared/components/ui/button";
import { cn } from "~/shared/lib/utils";
import { digSound } from "./dig-sound";
import { useSoundSetting } from "./use-sound-setting";

/** Speaker button that turns dig sound on or off. 44px square for touch. */
export function SoundToggle({
  className,
  label = "Dig sound",
  onToggle,
}: {
  className?: string;
  label?: string;
  /** Called with the new value on each tap, so another sound engine can unlock in the same gesture. */
  onToggle?: (on: boolean) => void;
}) {
  const [on, setOn] = useSoundSetting();
  return (
    <Button
      variant="outline"
      size="icon"
      aria-pressed={on}
      aria-label={label}
      onClick={() => {
        setOn(!on);
        onToggle?.(!on);
        // Turning sound on is a tap, so the audio context may start now.
        if (!on) digSound.unlock();
      }}
      className={cn("size-11 rounded-full", className)}
    >
      {on ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}
    </Button>
  );
}
