import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";

/** How long shared, user-independent reads may be served from the cache. */
export const SHARED_CACHE_SECONDS = 60;

/**
 * Serves a shared read from Next's data cache for up to a minute. `read` must not depend on the
 * signed-in user, and `key` must name every input it uses. Writers call `invalidateShared` with
 * one of `tags` so the next read sees their change.
 */
export function readShared<T>(
  read: () => Promise<T>,
  options: { key: readonly string[]; tags: readonly string[] },
): Promise<T> {
  return unstable_cache(read, [...options.key], {
    revalidate: SHARED_CACHE_SECONDS,
    tags: [...options.tags],
  })();
}

/** Drops cached shared reads carrying `tag`, so the very next read goes to the database. */
export function invalidateShared(tag: string): void {
  revalidateTag(tag, { expire: 0 });
}

/** Re-renders a statically cached page on its next visit, for changes its HTML shows. */
export function invalidateSharedPath(path: string): void {
  revalidatePath(path);
}
