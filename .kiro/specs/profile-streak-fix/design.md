# Profile streak fix: design

One function changes: `createTrpcPorts` in `src/features/shop/trpc-ports.ts`.

```ts
import { addDays, utcDate } from "~/features/daily-dig";

export function createTrpcPorts(client: ShopClient, now: () => Date = () => new Date()): Ports {
  ...
    profile: {
      ...
      async streak() {
        const [latest] = await client.daily.history.query({ limit: 1 });
        if (!latest) return 0;
        // Same rule as currentStreak: a streak is alive only when it ends today or yesterday (UTC).
        if (latest.date < addDays(utcDate(now()), -1)) return 0;
        return (await client.daily.summary.query({ date: latest.date })).streak;
      },
    },
}
```

- Dates are `YYYY-MM-DD` strings, so string comparison orders them.
- `~/features/daily-dig` index is pure (its line 1 says so) and other features already import it (`home-hill`), so the import is allowed.
- The existing caller `src/features/shop/ports-provider.tsx` passes one argument and keeps working.

## Tests (`src/features/shop/trpc-ports.test.ts`)

- Existing "reads the streak from the summary of the latest played date": pass a clock fixed to the fixture's latest date, so it stays green.
- New: latest date = yesterday returns the summary streak.
- New: latest date = two days before Today returns 0 and `daily.summary` is not called.
- Existing "answers 0 when nothing was played" stays.
- Property (fast-check, already a dev dependency): for an offset k in 0..30 days between Latest_Date and Today, `streak()` returns the summary streak when k <= 1 and 0 when k >= 2.
