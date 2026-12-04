"use client";

import { createElement, type ReactElement, useCallback, useState } from "react";
import type { SharePayload } from "./payload";
import { ShareSheet } from "./share-sheet";

/** `const { open, sheet } = useShareSheet(payload)`: render `{sheet}` and call `open` from your own button. */
export function useShareSheet(payload: SharePayload): { open: () => void; sheet: ReactElement } {
  const [isOpen, setOpen] = useState(false);
  const open = useCallback(() => setOpen(true), []);
  return {
    open,
    sheet: createElement(ShareSheet, { payload, open: isOpen, onOpenChange: setOpen }),
  };
}
