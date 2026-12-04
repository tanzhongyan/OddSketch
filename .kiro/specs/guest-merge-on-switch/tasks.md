# Tasks (one chat; branch fix/guest-merge-on-switch, from main after batch 2 merges)

Files: src/features/account/components/account-menu.tsx (+ its test), src/shared/components/crayon/link-cta.tsx, link-cta.test.tsx.

- [x] 1 Test first: with fixtures=false, a Google return with a kept guest token calls account.mergeGuest once with that token; success shows the "came with you" toast, a throw shows "stayed behind". Red, then green.
- [x] 2 Same for afterEmailSignIn.
- [x] 3 Wire the live merge; remove the stub and comment.
- [x] 4 Update the card text and its test.
- [ ] 5 Shots of the conflict card at 320 and 1180, light and dark, before and after. (open: before and after shots not recorded)
- [x] 6 make test-unit, lint, typecheck on own files; commit own paths.
      Gate as usual (lefthook run pre-push twice, fresh chat).
