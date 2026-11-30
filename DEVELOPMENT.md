# Development

Setup, commands and gates are in [README.md](README.md) and [AGENTS.md](AGENTS.md). This file holds local-only tooling notes.

## Mock room server

Ghost Rooms talk to a Cloudflare Worker. Until the Worker is deployed, `make mock-rooms` starts a local stand-in so the room screens run with no Worker.

1. Run `make mock-rooms`. It listens on port 8787, or on `MOCK_ROOMS_PORT`.
2. Set `NEXT_PUBLIC_ROOMS_URL="ws://localhost:8787"` in `.env`, then run `make dev`.
3. Open `/rooms`. Room `ABCD` exists on start. Create more from the page.

The server speaks the room protocol in `src/features/ghost-rooms/room-protocol.ts`, so the real transport and screens run unchanged.

- `/lobby` sends the public room cards. Two of them (`WXYZ`, `QRST`) are static and show a full room and a gone room.
- `/rooms/<CODE>` runs a small simulation: a bot named Bix joins every new room, the fuse runs, hearts drop on a burnt turn, and the match ends with a credit message.
- `POST /rooms` creates a room from the settings JSON. More than 20 creates a minute answer 429 with `Retry-After`.
- Every client frame goes through `parseMessage`; invalid frames are dropped.
- It has no auth and keeps all state in memory. Never deploy it.

## Spike S1 procedure

Spike S1 checks that the pretrained DoodleNet model reads doodles from our palette canvas.

1. Export about 200 doodles of one class (for example `cat`) as PNGs from the 320x240 canvas. Draw them on the real canvas, ideally from several people.
2. Run `make dev` and open `/dev/s1`. The page returns 404 in production builds.
3. Type the target label, which must be one of the model labels, then pick the PNGs. Each file is drawn on a white 320x240 canvas and sent to the real recogniser.
4. Read the JSON: top-1 and top-3 hits, `modelBytes`, median and p95 inference milliseconds and a `verdict`. Use "Download JSON" to keep it.
5. Repeat for a few classes. Run it once on a mid-range phone on the LAN, since the speed bar is for that device.

Pass bars (`docs/product/tech-stack.md`): top-3 rate of at least 80% over 200 doodles, model under 10 MB, inference under 50 ms. The tally logic is `src/features/doodle-recognition/benchmark.ts`.
