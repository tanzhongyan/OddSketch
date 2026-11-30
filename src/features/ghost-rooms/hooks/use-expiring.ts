"use client";

import { useEffect, useState } from "react";

/**
 * Returns `value` for `ms` after `key` changes, then null. A new `key` restarts the window, so a
 * banner for one event shows once. Pass a null `value` to show nothing.
 */
export function useExpiring<T>(value: T | null, key: unknown, ms: number): T | null {
  const [expiredKey, setExpiredKey] = useState<unknown>(undefined);
  useEffect(() => {
    if (value === null) return;
    const id = setTimeout(() => setExpiredKey(key), ms);
    return () => clearTimeout(id);
  }, [value, key, ms]);
  return value !== null && expiredKey !== key ? value : null;
}
