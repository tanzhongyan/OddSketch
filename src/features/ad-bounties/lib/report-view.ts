import type { RequestsPort } from "./requests-port";

/**
 * Reports that a pinned drawing sat in a slot long enough to count (the slot waits 1 s on screen).
 * The slot reads the result as "an impression went through", so a repeat view inside the hour
 * (`counted: false`) is still accepted. Only a failed call is not, and the slot then falls back.
 */
export async function reportView(
  port: Pick<RequestsPort, "viewAd">,
  slotId: string,
  adEntryId: string,
): Promise<boolean> {
  try {
    await port.viewAd({ slotId, adEntryId });
    return true;
  } catch {
    return false;
  }
}
