# Implementation Plan: One clear Create room button, and a real Quick join

**Goal:** The For sale sign is a picture, and Quick join takes the player into an open room.

**Architecture:** A pure `quickJoinHref` picks the room; `RoomActions` gets the live rooms; the sign becomes a paper notice.

**Tech Stack:** React 19, Next.js, Tailwind, Vitest, Storybook.

**Spec:** `.kiro/specs/room-buttons/requirements.md` and `design.md`.

## Global Constraints

- Same worker as the home-billboards plan (both edit `home-modes.tsx`); do this plan after that one's commit.
- No server change; no new dependency.

## Review Focus

- Rooms that are all full or mid-match: Quick join goes to `/rooms`.
- The room list failing or still loading: Quick join goes to `/rooms`, no error.
- A room opening while the page is up: the Quick join link changes to it.
- Keyboard: Tab never lands on the sign; Create room, Join by code and Quick join are the three stops.
- Screen readers: the sign is not announced as a link.

## Tasks

- [ ] 1. Picture sign and real Quick join
  - Files: create `src/features/home-hill/quick-join.ts`, `quick-join.test.ts`; modify `components/room-actions.tsx`, `components/village.tsx`, `components/home-modes.tsx`, `copy.ts`, the tests and stories that cover them; create `.kiro/specs/room-buttons/{requirements,design,tasks}.md` from the conductor's text.
  - Produces: `quickJoinHref(rooms, fallback): string`; `RoomActions({ rooms })`; `EmptyVillagePlot()` with no props.
  - Step 1: failing tests: no rooms gives the fallback; only full or mid-match rooms give the fallback; two open rooms give the one with more players (`/rooms/<code>`); the empty plot renders no `<a>` and is `aria-hidden`.
  - Step 2: `make test-unit` FAIL. Step 3: implement. Step 4: `make test-unit` PASS.
  - Step 5: stories (0 rooms, only full, one open; light and dark; 390px and 1440px). Check the sign no longer looks like a plank.
  - Step 6: `make test-unit`, lint and typecheck PASS; commit.
  - _Requirements: B1.1-B1.3, B2.1-B2.4, B3.1-B3.2_
