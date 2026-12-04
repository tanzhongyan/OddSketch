// Vitest setupFiles entry. Next's data cache only exists inside the Next runtime, so tests get an
// in-memory stand-in with the same contract: results are kept per key, `revalidateTag` drops every
// entry carrying that tag, and entries expire after their `revalidate` seconds.

import { vi } from "vitest";

vi.mock("next/cache", () => {
  type Entry = { value: unknown; tags: string[]; expiresAt: number };
  const entries = new Map<string, Entry>();

  const unstable_cache =
    <A extends unknown[], R>(
      read: (...args: A) => Promise<R>,
      keyParts: string[],
      options: { revalidate?: number | false; tags?: string[] } = {},
    ) =>
    async (...args: A): Promise<R> => {
      const key = JSON.stringify([keyParts, args]);
      const hit = entries.get(key);
      if (hit && hit.expiresAt > Date.now()) return structuredClone(hit.value) as R;
      const value = await read(...args);
      const ttl = typeof options.revalidate === "number" ? options.revalidate * 1000 : 60_000;
      entries.set(key, {
        value: structuredClone(value),
        tags: options.tags ?? [],
        expiresAt: Date.now() + ttl,
      });
      return value;
    };

  const revalidateTag = vi.fn((tag: string) => {
    for (const [key, entry] of entries) if (entry.tags.includes(tag)) entries.delete(key);
  });

  return { unstable_cache, revalidateTag };
});
