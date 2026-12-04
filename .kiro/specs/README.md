# Specs

One folder per capability. Each holds `requirements.md`, `design.md` and task lists. Merged specs keep their history as "From <old name>" sections. Live decisions are in [TRACKER.md](TRACKER.md).

Status is "done" when every task box is ticked, and "open (N)" with the count of unticked boxes. Open boxes carry a one-line note that says what is left.

| Spec                                                    | What it covers                                                        | Status                                |
| ------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------- |
| [ad-bounties](ad-bounties/)                             | Doodle Requests: drawing, voting, billboard                           | done                                  |
| [adblock-monetisation](adblock-monetisation/)           | No ad-block detection; house card for empty billboard slots           | done (no task list)                   |
| [admin](admin/)                                         | Admin access, console and owner gate                                  | open (1): owner verification          |
| [app-shell-and-comfort](app-shell-and-comfort/)         | Header sign-in, account panel, home page, legal pages                 | done                                  |
| [auth-switch](auth-switch/)                             | Real sign-in state in dev and preview; one safe switch-to-player flow | open                                  |
| [backend-hardening](backend-hardening/)                 | Shared helpers and small fixes after the backend review               | done                                  |
| [brand-icon-and-share](brand-icon-and-share/)           | Crayon icon, search appearance and share previews                     | open                                  |
| [board-copy](board-copy/)                               | Fewer, bigger words on the Board; advertiser call to action           | open                                  |
| [canvas-engine](canvas-engine/)                         | Canvas, palette, strokes, recorder and replay                         | done                                  |
| [cosmetic-art-sharp](cosmetic-art-sharp/)               | Cosmetic SVGs render at 512 px so profile art stays sharp             | WeiShen, shipped; boxes not ticked    |
| [cosmetics-in-play](cosmetics-in-play/)                 | Frames, pen effects and characters shown in play                      | done                                  |
| [daily-dig](daily-dig/)                                 | The solo daily run: themes, rounds, dig, summary                      | done                                  |
| [daily-dig-card-layout](daily-dig-card-layout/)         | Daily end-screen cards: bigger, alternating, never touching           | WeiShen, shipped; boxes not ticked    |
| [daily-dig-confetti](daily-dig-confetti/)               | Daily confetti bursts from the depth number                           | WeiShen, shipped; boxes not ticked    |
| [daily-dig-drawing-viewer](daily-dig-drawing-viewer/)   | Full-size drawing viewer on the Daily end screen                      | WeiShen, shipped; boxes not ticked    |
| [daily-dig-explosive-hit](daily-dig-explosive-hit/)     | Hit-stop, dirt fountain, layer break and crunchy dig sound            | WeiShen, shipped; boxes not ticked    |
| [db-hardening](db-hardening/)                           | Database integrity gaps from the platform review                      | done                                  |
| [db-squash-reset](db-squash-reset/)                     | Wipe production and squash to one migration                           | open (6)                              |
| [dev-acceleration](dev-acceleration/)                   | Faster local gates and hooks                                          | open (3)                              |
| [dig-feel](dig-feel/)                                   | Strike-synced digging, no deep-dig artifact, Daily layout fixes       | open                                  |
| [dig-juice](dig-juice/)                                 | Dig tools, sound, hit effects and the summary motion                  | done                                  |
| [dig-jump-and-bury-speed](dig-jump-and-bury-speed/)     | Stop the canvas jump; faster bury result                              | open (1): canvas-box check            |
| [dig-panel-width](dig-panel-width/)                     | Shaft column width on mid-size screens                                | done                                  |
| [docs-consolidation](docs-consolidation/)               | Root docs, README and spec cleanup                                    | open (README rewrite and screenshots) |
| [fe-be-contract](fe-be-contract/)                       | Shared contract package between front end and back end                | open (3): owner end-to-end steps      |
| [feature-flags](feature-flags/)                         | Server-enforced kill switches                                         | done (no task list)                   |
| [frontend-design-direction](frontend-design-direction/) | Crayon World as the visual direction                                  | done                                  |
| [ghost-room-juice](ghost-room-juice/)                   | Fuse balloon, sounds and room feedback                                | done                                  |
| [ghost-rooms](ghost-rooms/)                             | Multiplayer matches                                                   | done                                  |
| [guest-merge](guest-merge/)                             | Merge a guest into an existing player on sign-in                      | open (1): conflict-card shots         |
| [home-hill](home-hill/)                                 | The home hill: one hill, hill billboards, legal footer, sign links    | open (8): before and after shots      |
| [password-login](password-login/)                       | Email and password sign-in behind a flag                              | open (1): owner cloud steps           |
| [payments](payments/)                                   | Payment port, Stripe and Adyen adapters, webhooks                     | done                                  |
| [partner-applications](partner-applications/)           | Brand partner page, web application and admin review                  | open                                  |
| [perf-free-tier](perf-free-tier/)                       | Speed on Vercel Hobby and the Supabase free tier                      | open (8)                              |
| [platform](platform/)                                   | Auth, schema, ledger, retention, deploy                               | open (1): Cloudflare spend policies   |
| [platform-restructure](platform-restructure/)           | Index of the restructure specs                                        | done (no task list)                   |
| [power-ups](power-ups/)                                 | Power-ups, purchase proofs and the daily limit                        | done                                  |
| [profile-streak-fix](profile-streak-fix/)               | Profile streak reads the current streak                               | done                                  |
| [recognition-and-confirm](recognition-and-confirm/)     | Doodle recognition and submit                                         | open (1): spike S1 phone run          |
| [repo-cleanup](repo-cleanup/)                           | Remove unused files and Discord login                                 | done                                  |
| [room-buttons](room-buttons/)                           | Room entry buttons and quick join                                     | done                                  |
| [room-leave-now](room-leave-now/)                       | Leave a room at once                                                  | open (1): two-tab check               |
| [room-realtime-do](room-realtime-do/)                   | Worker and Durable Objects for rooms                                  | open (1): preview load run            |
| [room-results-guests](room-results-guests/)             | Stored match results with guests                                      | done                                  |
| [room-settings-and-rules](room-settings-and-rules/)     | Host settings and match rules                                         | done (no task list)                   |
| [rooms-polish](rooms-polish/)                           | Empty rooms close, honest labels, longer fuse, pumpkin centrepiece    | open                                  |
| [seo-geo](seo-geo/)                                     | Metadata, sitemap and structured data                                 | open (7)                              |
| [share-sheet](share-sheet/)                             | One share sheet for results and invites                               | open (7)                              |
| [shop-and-profile](shop-and-profile/)                   | Shop and profile screens, cosmetic picker                             | done                                  |
| [shop-profile-polish](shop-profile-polish/)             | Shop grouping, 2x2 sponsors, badges, USD prices, display-name edit    | open                                  |
| [shop-rarity](shop-rarity/)                             | Rarity edges and groups in the shop                                   | done                                  |
| [sponsor](sponsor/)                                     | Sponsor page, cosmetics catalogue and sponsor items                   | done                                  |
