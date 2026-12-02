import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

/** Longer animations are decoration (a fuse balloon inflating over the turn), not UI settling in. */
const SETTLE_MAX_MS = 1_000;

/**
 * Waits until no short CSS animation or transition is running. axe reads computed colours, so a
 * dialog or menu that is still fading in reports blended colours and false contrast failures.
 * Endless loops and long animations are ignored.
 */
async function settleAnimations(page: Page): Promise<void> {
  // Best effort: a page that never goes quiet (a live fuse) must not eat the turn, so give up after 1.5 s.
  await page
    .waitForFunction(
      (maxMs) => {
        return document.getAnimations().every((a) => {
          const timing = a.effect?.getComputedTiming();
          return (
            a.playState !== "running" ||
            !timing ||
            timing.iterations === Number.POSITIVE_INFINITY ||
            Number(timing.endTime) > maxMs
          );
        });
      },
      SETTLE_MAX_MS,
      { timeout: 1_500 },
    )
    .catch(() => undefined);
}

/** Runs axe once the page has settled. */
export async function analyzeSettled(page: Page) {
  await settleAnimations(page);
  return new AxeBuilder({ page }).analyze();
}
