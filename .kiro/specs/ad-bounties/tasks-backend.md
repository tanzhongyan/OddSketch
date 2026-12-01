# Backend order: Doodle Requests

Owner: Weishen (`@weishenl`). The full backend plan is `.kiro/specs/ad-bounties/tasks.md`; this file only fixes the order of its tickets against the other specs. Cross-spec order: `.kiro/specs/fe-be-contract/tasks-backend.md`.

Shapes: `packages/shared/contract/api/requests.ts` and `admin.ts`. Fixtures: `packages/shared/contract/fixtures/routes.ts` (`requestVariants`).

| Step | Ticket in `tasks.md`                                    | Waits for                                                    | Unblocks                           |
| ---- | ------------------------------------------------------- | ------------------------------------------------------------ | ---------------------------------- |
| 1    | 5. Contract: prizes, places, voting constants           | fe-be-contract tasks 1 and 6                                 | frontend F1, admin-console form    |
| 2    | 6. Schema                                               | step 1, platform schema tickets                              | 13 to 20                           |
| 3    | 4. Shared seeded random                                 | nothing; skip when daily-dig's rotation ticket made the file | 7, 8                               |
| 4    | 7, 8, 9, 10, 11. Pure voting rules                      | step 3                                                       | 16, 17                             |
| 5    | 12, 13, 14. Moderation, Request creation, picture route | step 2                                                       | admin-console Requirements 4 and 5 |
| 6    | 15, 16, 17, 18. Services                                | steps 2 and 4                                                | 19                                 |
| 7    | 19. Routers on the contract schemas                     | step 6, admin-access `adminProcedure`                        | fe-be-contract `RequestsPort` swap |
| 8    | 20, 21. Seed and gates                                  | step 7, frontend F1 (the seed picture)                       | checkpoint C4                      |

Proof for the whole order: `make check`.
