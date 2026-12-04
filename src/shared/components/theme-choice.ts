import { useTheme } from "next-themes";
import { flushSync } from "react-dom";

/** Local storage key that keeps the player's theme on this device. */
export const THEME_STORAGE_KEY = "oddsketch-theme";

export const themeChoices = ["light", "dark", "auto"] as const;

/** The theme a player picks: Light, Dark or Auto (follows the system). */
export type ThemeChoice = (typeof themeChoices)[number];

type NextTheme = "light" | "dark" | "system";

export function toNextTheme(choice: ThemeChoice): NextTheme {
  return choice === "auto" ? "system" : choice;
}

/** Map a stored next-themes value back to a choice; anything unknown is Auto. */
export function fromNextTheme(value: string | undefined): ThemeChoice {
  return value === "light" || value === "dark" ? value : "auto";
}

/**
 * Runs a theme change inside a 200 ms cross-fade. flushSync commits the change
 * before the callback returns, so the new class is on <html> when the browser
 * takes its snapshot. Skipped under reduced motion or without the API.
 */
export function changeThemeWithFade(change: () => void): void {
  if (
    !document.startViewTransition ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    change();
    return;
  }
  document.startViewTransition(() => {
    flushSync(change);
  });
}

export function useThemeChoice(): {
  choice: ThemeChoice;
  setChoice: (choice: ThemeChoice) => void;
} {
  const { theme, setTheme } = useTheme();
  return {
    choice: fromNextTheme(theme),
    setChoice: (choice) => changeThemeWithFade(() => setTheme(toNextTheme(choice))),
  };
}
