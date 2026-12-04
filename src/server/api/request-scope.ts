// Test-only: marks calls as inside a Next request for the cache stand-in in scripts/test-next-cache.ts.

type Scope = { run: <T>(store: true, fn: () => T) => T };

/** Runs every procedure call on `target` as if inside a Next request, so cache invalidation is allowed. */
export function inRequestScope<T extends object>(target: T): T {
  const scope = (globalThis as { __nextRequestScope?: Scope }).__nextRequestScope;
  if (!scope) return target;
  return new Proxy(target, {
    get: (obj, key, receiver) => {
      const value = Reflect.get(obj, key, receiver) as unknown;
      return (typeof value === "object" || typeof value === "function") && value !== null
        ? inRequestScope(value)
        : value;
    },
    apply: (fn, self, args) =>
      scope.run(true, () =>
        Reflect.apply(fn as unknown as (...a: unknown[]) => unknown, self, args),
      ),
  });
}
