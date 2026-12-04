// Vitest setupFiles entry. Next's data cache only exists inside the Next runtime, so tests get an
// in-memory stand-in with the same contract: results are kept per key, `revalidateTag` drops every
// entry carrying that tag (`{ expire: 0 }` is an immediate miss), entries expire after their
// `revalidate` seconds (`false` never), and invalidation throws outside a request scope, as the real
// calls do. `callerAs` marks tRPC procedure calls as in scope; other tests use `inRequestScope`.

import { AsyncLocalStorage } from "node:async_hooks";
import { vi } from "vitest";

const scope = new AsyncLocalStorage<true>();
(globalThis as { __nextRequestScope?: AsyncLocalStorage<true> }).__nextRequestScope = scope;

vi.mock("next/cache", () => {
  type Entry = { value: string; tags: string[]; expiresAt: number };
  const entries = new Map<string, Entry>();
  const requireScope = (call: string) => {
    if (!scope.getStore()) throw new Error(`Invariant: static generation store missing in ${call}`);
  };

  const unstable_cache =
    <A extends unknown[], R>(
      read: (...args: A) => Promise<R>,
      keyParts: string[],
      options: { revalidate?: number | false; tags?: string[] } = {},
    ) =>
    async (...args: A): Promise<R> => {
      const key = JSON.stringify([keyParts, args]);
      const hit = entries.get(key);
      if (hit && hit.expiresAt > Date.now()) return JSON.parse(hit.value) as R;
      const value = await read(...args);
      const ttl =
        options.revalidate === false ? Number.POSITIVE_INFINITY : (options.revalidate ?? 60) * 1000;
      entries.set(key, {
        value: JSON.stringify(value),
        tags: options.tags ?? [],
        expiresAt: Date.now() + ttl,
      });
      return JSON.parse(JSON.stringify(value)) as R;
    };

  const revalidateTag = vi.fn((tag: string, _profile?: string | { expire?: number }) => {
    requireScope("revalidateTag");
    for (const [key, entry] of entries) if (entry.tags.includes(tag)) entries.delete(key);
  });
  const revalidatePath = vi.fn((_path: string) => {
    requireScope("revalidatePath");
  });

  return { unstable_cache, revalidateTag, revalidatePath };
});
