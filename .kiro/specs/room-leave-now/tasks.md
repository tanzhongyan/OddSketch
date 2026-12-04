# Tasks (one chat; after batch 2 merges, because batch 2 edited room-machine.ts)

Files: packages/shared/contract/room-messages.ts (+test), packages/shared/contract/fixtures/messages.ts if needed, packages/shared/contract/match/room-machine.ts (+ room-machine.test.ts, property test), src/features/ghost-rooms/realtime/room-store.ts (+test), src/features/ghost-rooms/components/room-screen.tsx (+test).

- [x] 1 Contract: `leave` message, size cap. Test first.
- [x] 2 Machine: leaveNow. Tests first: mid-match leave -> out, no grace timer, present() count drops at once, host handed over, match ends if one player left; lobby leave -> removed; later rejoin allowed; socket close without leave still gets 20 s grace.
- [x] 3 Client: store.leave(); Leave room click calls it. Tests.
- [x] 4 make test-unit, make test-workers, lint, typecheck on own files; commit own paths.
- [ ] 5 Two-tab check in the dev server: tab A leaves mid-match, tab B sees A out and the room list count drop at once. Shots. (open: two-tab check not recorded)
      Gate as usual.
