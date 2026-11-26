# Supabase Realtime Limits and Spike S2 Results

## Self-hosted deployment (production)

Production runs self-hosted Supabase. Per-second rate limits are per-tenant settings in the `_realtime.tenants` table: `max_events_per_second` (default 100), `max_bytes_per_second` (default 100 000), `max_concurrent_users` (default 200), and `max_joins_per_second` (default 100). See [Supabase Realtime limits](https://supabase.com/docs/guides/realtime/limits).

At the current stroke rate (~19.5 batches/s), each broadcast costs 1 send plus 1 delivery per listener. An 8-player room produces ~156 messages/s. With the tenant default of 100 messages/s the room is rate-limited after about 42 seconds (`MessagePerSecondRateLimitReached`; 14.2% delivery over a 300 s run — see the "tenant default 100/s" column below).

The self-hosted deployment **must raise** the tenant's `max_events_per_second` (and `max_bytes_per_second`) to fit the expected number of concurrent rooms — roughly 160 messages/s per full 8-player room at the current rate. The Realtime self-host seed resets these columns to defaults when the tenant is re-seeded, so the deploy must set them **after** seeding (SQL update of `_realtime.tenants` or the Realtime tenant API).

Broadcast payload limit on self-hosted defaults to 256 KB, which is above the 140 KB `sync_reply` cap.

## Hosted Supabase plans, for reference (not used in production)

Documented limits from the [Supabase Realtime limits guide](https://supabase.com/docs/guides/realtime/limits) and the [Supabase Realtime messages usage guide](https://supabase.com/docs/guides/platform/manage-your-usage/realtime-messages). These are **not verified on hosted** (no hosted Supabase project is linked).

| Limit                              | Free            | Pro             | Pro (no spend cap) / Team | Enterprise       | Source                                                                                                   |
| ---------------------------------- | --------------- | --------------- | ------------------------- | ---------------- | -------------------------------------------------------------------------------------------------------- |
| Concurrent connections             | 200             | 500             | 10,000                    | 10,000+ (custom) | [Realtime limits](https://supabase.com/docs/guides/realtime/limits)                                      |
| Messages per second (project-wide) | 100             | 500             | 2,500                     | 2,500+ (custom)  | [Realtime limits](https://supabase.com/docs/guides/realtime/limits)                                      |
| Channel joins per second           | 100             | 500             | 2,500                     | 2,500+ (custom)  | [Realtime limits](https://supabase.com/docs/guides/realtime/limits)                                      |
| Channels per connection            | 100             | 100             | 100                       | 100+             | [Realtime limits](https://supabase.com/docs/guides/realtime/limits)                                      |
| Broadcast payload size             | 256 KB          | 3,000 KB (3 MB) | 3,000 KB (3 MB)           | 3,000+ KB        | [Realtime limits](https://supabase.com/docs/guides/realtime/limits)                                      |
| Postgres Changes payload size      | 1,024 KB (1 MB) | 1,024 KB (1 MB) | 1,024 KB (1 MB)           | 1,024+ KB        | [Realtime limits](https://supabase.com/docs/guides/realtime/limits)                                      |
| Messages per month (included)      | 2,000,000       | 5,000,000       | 5,000,000                 | Custom           | [Realtime messages usage](https://supabase.com/docs/guides/platform/manage-your-usage/realtime-messages) |

Notes from the documentation:

- Supabase documents **project-wide** messages per second rather than a separate per-client or per-channel rate limit.
- Each Broadcast counts as 1 message sent plus 1 message per subscribed listener receiving it. At 8 players (1 drawer + 7 watchers), 19.5 events/s sent produces ~156 messages/s, which exceeds the Free plan's 100 messages/s ceiling.
- Hosted behavior under sustained load is **not verified on hosted**.

## Measured local runs (Spike S2)

Command:

```bash
SMOKE_CLIENTS=8 SMOKE_SECONDS=300 make smoke-realtime
```

Run against local Docker Supabase (`http://127.0.0.1:54321`, `supabase/smoke/realtime-smoke.mjs`):

| Metric              | 300 s, tenant default 100/s   | 300 s, tenant limit 10 000/s | 3 s sanity run | Pass bar |
| ------------------- | ----------------------------- | ---------------------------- | -------------- | -------- |
| Clients             | 8 (1 drawer, 7 watchers)      | 8 (1 drawer, 7 watchers)     | 8              | 8        |
| Batches sent        | 5,856                         | 5,857                        | 58             | —        |
| `events/s sent`     | 19.5                          | 19.5                         | 19.3           | —        |
| `max payload bytes` | 177                           | 177                          | 159            | <= 8,192 |
| Deliveries          | 5,803 / 40,992 (14.2%)        | 40,999 / 40,999 (100.0%)     | 406 / 406      | 100%     |
| `median ms`         | 3                             | 3                            | 3              | < 150    |
| `p95` / `max` ms    | 5 / 23                        | 5 / 47                       | 5 / 12         | —        |
| Result              | **FAIL** (exit 1 on delivery) | **PASS** (exit 0)            | **PASS**       | PASS     |

All non-delivery checks passed in every run: anonymous sign-in (8/8), private channel join (8/8), presence sync (8/8), WebSocket stayed up (0 channel drops), median latency < 150 ms, and RLS refused `scratch:NOPE`.

In the "tenant default 100/s" run, deliveries stopped after 829 batches (`829 * 7 = 5,803`, ~42.5 s) because sustained traffic (~156 messages/s across 8 clients) exceeded the local Realtime tenant rate limit (100 messages/s). With the tenant limit raised to 10,000 messages/s all 40,999 deliveries arrived with 100% reliability over 300 seconds.

These runs are against local Docker on one machine. Local latency does not prove production latency; network hops, TLS, and load-balancer overhead are not measured here.
