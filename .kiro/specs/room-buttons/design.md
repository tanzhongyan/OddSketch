# Design: One clear Create room button, and a real Quick join

Files under `src/features/home-hill/`.

- `quick-join.ts` (new, pure): `quickJoinHref(rooms: readonly LobbyCard[], fallback: string): string`, using `sortRoomCards` and `roomCardState` from `~/features/ghost-rooms`.
- `components/room-actions.tsx`: `RoomActions({ rooms }: { rooms: readonly LobbyCard[] })`; the Quick join link uses `quickJoinHref(rooms, HOME_COPY.multiplayer.href)`.
- `components/home-modes.tsx`: passes `rooms` to `RoomActions` (one line). This file is shared with the home-billboards plan, so the same worker does both plans.
- `components/village.tsx`: `EmptyVillagePlot` loses `href`; the sign becomes an `aria-hidden` paper notice (`bg-card`, a nail dot, slight tilt, no hover, no link) reading "For sale" / "Empty plot". `home-modes.tsx` stops passing `href`.
- `copy.ts`: add `forSale: "For sale"` and `emptyPlot: "Empty plot"` under `multiplayer`.
- Tests and stories: `quick-join.test.ts`; update tests that expect the sign link; home stories with 0 rooms, only full rooms, and one open room.
