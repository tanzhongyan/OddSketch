# Development

Setup, commands and gates are in [README.md](README.md) and [AGENTS.md](AGENTS.md). This file holds local-only tooling notes.

## Mock room server

`make mock-rooms` starts a local stand-in for the realtime Worker, so the room screens run with no Worker and no Supabase.

1. Run `make mock-rooms`. It listens on port 8787, or on `MOCK_ROOMS_PORT`.
2. Set `NEXT_PUBLIC_ROOMS_URL="ws://localhost:8787"` in `.env`, then run `make dev`.
3. Open `/rooms`. Public room `ABCD` exists on start. Create more from the page.

Each room runs the same room machine as the Worker (`packages/shared/contract/match/room-machine.ts`), so the messages, errors and close codes match.

- It serves the Worker's paths: the `/lobby` and `/rooms/<CODE>` sockets, `GET /rooms/<CODE>` (404 for an unknown code), `POST /rooms/<CODE>/init`, the admin `view`, `close` and `kick` endpoints and `GET /lobby/cards`, behind `WORKER_SECRET` (default `mock-worker-secret`).
- `POST /rooms` creates a room from the settings JSON for the browser's room directory. More than 20 creates a minute answer 429 with `Retry-After`.
- A bot named Bix joins every new room, is always ready and buries the first unused class of its turn. Match results are credited by the mock itself.
- It reads the user id from the token's `sub` without verifying it, or makes a fresh id. Power-up proofs are checked with `POWERUP_PROOF_SECRET` (default: the contract fixture secret).
- Two static cards (`WXYZ`, `QRST`) show a full room and a busy one. Never deploy it.

## Spike S1 procedure

Spike S1 checks that the pretrained DoodleNet model reads doodles from our palette canvas.

1. Export about 200 doodles of one class (for example `cat`) as PNGs from the 320x240 canvas. Draw them on the real canvas, ideally from several people.
2. Run `make dev` and open `/dev/s1`. The page returns 404 in production builds.
3. Type the target label, which must be one of the model labels, then pick the PNGs. Each file is drawn on a white 320x240 canvas and sent to the real recogniser.
4. Read the JSON: top-1 and top-3 hits, `modelBytes`, median and p95 inference milliseconds and a `verdict`. Use "Download JSON" to keep it.
5. Repeat for a few classes. Run it once on a mid-range phone on the LAN, since the speed bar is for that device.

Pass bars (`docs/product/tech-stack.md`): top-3 rate of at least 80% over 200 doodles, model under 10 MB, inference under 50 ms. The tally logic is `src/features/doodle-recognition/benchmark.ts`.
