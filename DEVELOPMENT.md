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
