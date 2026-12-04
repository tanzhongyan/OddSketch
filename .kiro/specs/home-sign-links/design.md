# Home sign links: design

- One file changes: src/features/home-hill/components/home-modes.tsx.
- ModeSign gets a new required prop `href: string`. The three callers pass HOME_COPY.daily.href, HOME_COPY.multiplayer.href and HOME_COPY.draw.href from src/features/home-hill/copy.ts.
- Inside the existing h2, a Next.js Link wraps the icon chip and the title. The Link uses a stretched layer: `after:absolute after:inset-0 after:content-['']` so the whole sign is the click area. The LabelTag root is the positioning parent (relative). Do not add a second positioned parent in between.
- Link colour is inherited (`text-inherit`), no underline (`no-underline`), cursor pointer.
- Focus: the ring shows on the sign while the link has keyboard focus. Use focusOutline on the Link's after layer or `has-[a:focus-visible]` on the sign; it must look like the buttons' ring.
- The existing before: tape pseudo-element on LabelTag stays untouched.
- No other markup changes. The line and facts stay as they are, as plain text under the link layer.

## Testing

- New src/features/home-hill/components/home-modes.test.tsx: renders HomeModes, finds the three links by role and name ("Daily Dig", "Ghost Rooms", "Doodle Requests"), checks href /daily, /rooms, /board, and that the line and facts text are still present. Written first, run red, then green.
- Before/after screenshots of / at 320, 700, 1180, 1440 px, light and dark (html class 'dark'), pixel compare. Only the countdown digits may differ.
