# Backend tasks: Doodle Requests contract (S58)

Owner: Weishen. The existing `tasks.md` of this spec stays the full backend plan; this file lists only what the contract changed. Order across specs: `.kiro/specs/fe-be-contract/tasks-backend.md` (B6 and B7).

Shapes: `packages/shared/contract/api/requests.ts` and `admin.ts`. Fixtures: `fixtures/routes.ts` (`requestVariants`).

- [ ] R1. Replace the route schemas in `src/features/ad-bounties/schemas/ad-bounties.ts` with the contract schemas. Keep `parseDescription`, `sniffImage` and the other server-only helpers there. Names to import: `requestSchema`, `adsListOutputSchema`, `adsSubmitInputSchema`, `votesDuelInputSchema`, `duelSchema`, `votesCastInputSchema`, `seedCampaignInputSchema`, `advanceCampaignInputSchema`, `reportQueueSchema`.
- [ ] R2. `ads.list` returns `{ requests, pinned }`: `description`, `requesterName`, `requesterLink`, `referenceImage: { url, alt } or null`, `rewardCosmeticId`, `status`, `drawEndsAt`, `voteEndsAt`, `slots`. No picture bytes or content type. Timestamps are ISO strings (K12).
- [ ] R3. `votes.duel` returns `description`, `referenceImage` and `requesterName` with the pair.
- [ ] R4. `admin.seedCampaign` takes `description`, `requesterName` or null, `link` or null (null when no name), `rewardCosmeticId`, `referenceImage: { base64, alt } or null`, the three dates and `slots`. Picture rules from the contract constants: PNG, JPEG or WebP decided from the bytes, at most `REFERENCE_IMAGE_MAX_BYTES` (256 KiB) and `REFERENCE_IMAGE_MAX_SIDE_PX` (1024) on a side, alt text required. Errors: `reference_image_invalid`, `moderation_flagged`, `moderation_unavailable` (nothing stored on any of them).
- [ ] R5. `GET /api/requests/[id]/reference` serves the stored picture with its content type, `nosniff` and a long cache; 404 for a draft, an unknown id or a Request with no picture. Its URL is the `url` field of `referenceImageSchema`.
- [ ] R6. Add `request_not_open` for `ads.submit` and `votes.cast` outside the window.
- [ ] R7. Add `admin.whoami` and `admin.themeFailRates` (see `admin-access` and `admin-console`); every `admin.*` route answers `NOT_FOUND` for a non-admin.

Proof: `make test` (db tests), the drift tests of `fe-be-contract` B2, and `bun run test:unit packages/shared/contract`.
