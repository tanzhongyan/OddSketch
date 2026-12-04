"use client";

import { type Dispatch, type SetStateAction, useEffect, useState } from "react";

/**
 * Rows of a cursor-paged console list. The first page replaces the rows; each later page appends
 * the rows not seen yet. The setter lets a screen patch rows after a mutation.
 */
export function useAccumulatedPages<Row, Key>(
  page: { items: readonly Row[] } | undefined,
  cursor: string | undefined,
  keyOf: (row: Row) => Key,
): [Row[], Dispatch<SetStateAction<Row[]>>] {
  const [rows, setRows] = useState<Row[]>([]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: keyOf is a pure accessor; a new closure each render must not re-append the page.
  useEffect(() => {
    if (!page) return;
    if (!cursor) {
      setRows([...page.items]);
      return;
    }
    setRows((prev) => {
      const seen = new Set(prev.map(keyOf));
      return [...prev, ...page.items.filter((row) => !seen.has(keyOf(row)))];
    });
  }, [page, cursor]);

  return [rows, setRows];
}
