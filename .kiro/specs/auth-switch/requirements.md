# Honest sign-in state and a safe player switch (requirements)

Owner reports (2026-12-03): after signing out, playing as a guest and then signing back in with Google, "Switch to that player" sends you to Google and you come back signed out. Preview also showed an empty shop and profile while signed in with Google.

Repro on 2026-12-04, local stack with seeded accounts:

- `src/app/layout.tsx:41` passes `fixtures={NODE_ENV !== "production"}` to the header. In dev and preview builds the account menu shows a fake profile ("Moody Teapot 4821 · Signed in with Google").
- That fixture profile shares the `PROFILE_KEY` cache slot (`src/features/shop/use-shop.ts:33`) with the real profile, so whichever loads first wins. /profile showed the fake name next to the real 100,000 points, and /shop flipped between "Sign in" and the fake account.
- The merge after a dev sign-in is fake too (`fixtureMerge`, `account-menu.tsx:84`).
- An email sign-in from a guest lands on the existing player with no prompt.
- The Google conflict panel ("Switch to that player / Stay a guest", `link-cta.tsx:58-74`) lives only inside the header menu.

## Requirements

### AS1 Real state everywhere

1. THE header, the account panel, /profile and /shop SHALL show the real session in every environment. Fixtures SHALL only load in Storybook and tests, never from `NODE_ENV`.
2. Fixture data SHALL never share a cache key with live data.
3. A test SHALL fail if any `src/app/**` file passes `fixtures` derived from the environment.

### AS2 Switching to an existing player

1. WHEN a guest signs in (Google or email) to an account that already has a player, THE app SHALL show one shared dialog, not a header-only panel: "That account already has a player: <name>, <points> pts. Switch to it? Your guest progress (<n> pts, <k> digs) will be added to it." with "Switch" and "Stay a guest".
2. "Switch" SHALL finish in one trip. The OAuth round trip happens once; on return the app completes the merge and lands signed in on the existing player. The player SHALL never land signed out.
3. The merge SHALL be idempotent. Re-running it after a reload or a double click SHALL not double-count points.
4. "Stay a guest" SHALL keep the guest session and sign out of the other account.
5. Email sign-in SHALL use the same dialog before merging.

### AS3 Proof

1. An e2e test (Playwright with local Supabase): sign in with email as `player@oddsketch.test`, sign out, play a Daily round as a guest, sign in again with email, choose Switch. Expect: signed in as player@, guest points added once, no sign-out.
2. A unit test covers the OAuth return path: state survives the redirect (query parameter or storage) and finishing the merge is idempotent.
3. A manual Google check on preview after deploy, recorded in the ticket.

## Not doing

- Google consent-screen branding (`OPERATIONS.md`, owner action).
