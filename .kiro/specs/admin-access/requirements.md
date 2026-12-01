# Requirements Document

## Introduction

Admin rights come from two places only. Super-admins are the Supabase user ids in env `SUPER_ADMIN_USER_IDS`. Staff are users that a super-admin grants in the console, stored in an allowlist table. Every admin signs in with the normal Supabase login on a linked Google or Discord account, then passes a TOTP second factor at AAL2. Admin sessions last 8 hours. Everyone else sees a plain 404 page and gets `NOT_FOUND` from every admin procedure (decision S33). There is no Cloudflare Access layer.

This spec covers access only. The screens are in [admin-console](../admin-console/requirements.md). Design: [design.md](design.md).

Related specs: [platform](../platform/requirements.md) (auth states, env matrix), [fe-be-contract](../fe-be-contract/requirements.md) (route contract, ownership).

## Glossary

- **Super_Admin**: A linked user whose Supabase user id is listed in `SUPER_ADMIN_USER_IDS`.
- **Staff_Allowlist**: The table `admin_allowlist`: user id, role `staff`, granted by, granted at.
- **Staff**: A linked user with a row in the Staff_Allowlist.
- **Admin**: A Staff or a Super_Admin.
- **Listed_User**: A user who would be an Admin if their session were at AAL2 and inside the Admin_Window.
- **AAL2**: Supabase authenticator assurance level 2, reached by verifying a TOTP factor.
- **Admin_Window**: `ADMIN_SESSION_MS`, 8 hours, counted from the TOTP verification time in the token's `amr` claim.
- **Admin_Cookie**: The signed, HTTP-only cookie `__Host-os_admin` that lets the server render console pages.
- **Step_Up**: The TOTP enrolment or challenge screen that a Listed_User sees on the `/admin` 404 page.
- **Admin_Audit**: The append-only table `admin_audit`: time, actor, actor role, action, target, detail, result and request id.
- **Plain_404**: The app's own not-found page with HTTP status 404, the same as for any unknown URL.

## Requirements

### Requirement 1: Who is an Admin

**User Story:** As the owner, I want admin rights to come only from the env list and the allowlist table, so that no sign-up, token claim or UI trick can create an admin.

#### Acceptance Criteria

1. THE server SHALL resolve the role of a caller as `super_admin` WHEN their user id is in `SUPER_ADMIN_USER_IDS`, else as `staff` WHEN they have a Staff_Allowlist row, else as no role.
2. THE server SHALL resolve the role on every admin request from the env value and a fresh Staff_Allowlist read, with no cache.
3. THE server SHALL ignore any role in token claims, `user_metadata` and `app_metadata`.
4. IF the caller is an anonymous Supabase user, THEN THE server SHALL give no role, even when the id is listed.
5. THE `admin_allowlist` and `admin_audit` tables SHALL have row-level security on with no policy (TRACKER T6).
6. THE `src/server/auth/index.ts` module SHALL contain no `ADMIN_USER_IDS` read and no `parseAdminIds` function.
7. THE session object built from token claims SHALL carry no role field.

### Requirement 2: Super-admin list in env

**User Story:** As the owner, I want the super-admin list checked at boot, so that a typo fails fast instead of locking me out quietly.

#### Acceptance Criteria

1. THE `src/shared/config/env.js` module SHALL declare `SUPER_ADMIN_USER_IDS` as a server-only, optional, comma-separated list of UUIDs.
2. WHEN the app boots with an entry in `SUPER_ADMIN_USER_IDS` that is not a UUID, THE env validation SHALL fail with a message naming the variable.
3. THE env parser SHALL trim spaces, drop empty entries and drop duplicates.
4. WHEN `SUPER_ADMIN_USER_IDS` is unset or empty, THE server SHALL boot and resolve no Super_Admin.
5. THE `src/shared/config/env.js` module SHALL contain no `ADMIN_USER_IDS` entry.
6. THE env value SHALL be read only through `{ env }` from `~/shared/config/env`.

### Requirement 3: Staff grants and revokes

**User Story:** As a super-admin, I want to grant and revoke staff from the console, so that I never edit the database by hand.

#### Acceptance Criteria

1. THE server SHALL provide `admin.staff.grant`, `admin.staff.revoke` and `admin.staff.resetFactor` as `superAdminProcedure` routes.
2. WHEN a Super_Admin grants staff to a user id, THE server SHALL insert a Staff_Allowlist row and an Admin_Audit row in one transaction.
3. IF the target of a grant is unknown, anonymous or already a Super_Admin, THEN THE server SHALL reject it with `BAD_REQUEST` and write nothing.
4. WHEN a grant names a user who already has a row, THE server SHALL change nothing and return the existing row.
5. WHEN a Super_Admin revokes staff, THE server SHALL delete the Staff_Allowlist row and insert an Admin_Audit row in one transaction.
6. WHEN staff is revoked, THE revoked user's next admin request SHALL get `NOT_FOUND`.
7. WHEN a Super_Admin resets a Staff's second factor, THE server SHALL delete that user's TOTP factors through the Supabase admin API and write an Admin_Audit row with the result.
8. THE Staff_Allowlist SHALL hold no `super_admin` row; the env list is the only source of that role.

### Requirement 4: Second factor and the Admin_Window

**User Story:** As an admin, I want a second factor on top of my Google or Discord login, so that a stolen social account is not enough.

#### Acceptance Criteria

1. THE admin sign-in SHALL be the same Supabase login that players use, with no separate admin login form.
2. WHEN a Listed_User with no verified TOTP factor opens `/admin`, THE Step_Up SHALL show TOTP enrolment with a QR code, the secret as text and a 6-digit code field.
3. WHEN a Listed_User with a TOTP factor opens `/admin` below AAL2 or outside the Admin_Window, THE Step_Up SHALL show the TOTP challenge.
4. WHEN the Step_Up verifies a code, THE client SHALL refresh the Supabase session and open the console without a second sign-in.
5. IF a code is wrong, THEN THE Step_Up SHALL show "That code did not work. Try the newest one." and keep the field focused.
6. THE server SHALL accept an admin call only WHEN the verified token has `aal` equal to `aal2` and a `totp` entry in `amr` younger than the Admin_Window.
7. WHEN the Admin_Window ends, THE next admin call SHALL get `NOT_FOUND` and the next console page load SHALL show the Step_Up challenge.
8. THE Step_Up SHALL pass the axe check, be usable by keyboard only, and announce errors through a live region.

### Requirement 5: Console entry and the Admin_Cookie

**User Story:** As the owner, I want console pages rendered only for a verified admin on the server, so that the page status and HTML give nothing away.

#### Acceptance Criteria

1. WHEN an Admin at AAL2 calls `POST /api/admin/session` with a bearer token, THE server SHALL set the Admin_Cookie and answer 204.
2. THE Admin_Cookie SHALL be `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`, signed with `ADMIN_SESSION_SECRET`, and expire when the Admin_Window ends.
3. THE Admin_Cookie SHALL carry only the user id and the expiry time.
4. WHEN a console page renders, THE server SHALL verify the Admin_Cookie signature and expiry, then resolve the role fresh by Requirement 1.
5. IF the Admin_Cookie is missing, invalid, expired or its user has no role, THEN THE console page SHALL render the Plain_404.
6. WHEN a Staff opens a Super_Admin page, THE server SHALL render the Plain_404.
7. WHEN an Admin presses "Leave console", THE client SHALL call `DELETE /api/admin/session`, which clears the Admin_Cookie, then open the home page.
8. IF a caller without an admin role calls `/api/admin/session`, THEN THE route SHALL answer 404 with the same body as an unknown API route.
9. THE `ADMIN_SESSION_SECRET` SHALL be server-only, at least 32 characters, and validated in `src/shared/config/env.js`.

### Requirement 6: Plain 404 for everyone else

**User Story:** As the owner, I want the admin area to look absent to everyone else, so that probing teaches an attacker nothing.

#### Acceptance Criteria

1. IF a visitor without a valid Admin_Cookie opens any `/admin` URL, THEN THE server SHALL answer with the Plain_404.
2. THE server response to an `/admin` URL without a valid Admin_Cookie SHALL be the same in status and HTML for a guest, a linked non-admin and a Listed_User.
3. THE Step_Up SHALL appear only after the client gate probe `admin.whoami` answers, and only for a Listed_User.
4. IF a caller who is not an Admin calls an admin procedure, THEN THE server SHALL return `NOT_FOUND` with the message of an unknown procedure, never `UNAUTHORIZED` or `FORBIDDEN`.
5. THE `admin.whoami` route SHALL answer a Listed_User below AAL2 or outside the Admin_Window with only `{ step: "verify" }`, and answer an Admin with `{ step: "ready", role }`.
6. WHEN an admin call is refused, THE server SHALL log a JSON line with the path, the user id if known and the reason, and SHALL not send the reason to the caller.
7. WHEN an admin call by a signed-in user is refused, THE server SHALL write an Admin_Audit row with action `access.denied`.
8. THE server SHALL not lock an account after failed attempts; refusals are logged and rate-limited only.
9. THE client SHALL call `admin.whoami` only on `/admin` URLs and only for a linked session.
10. WHEN `admin.whoami` answers `verify`, THE Step_Up SHALL list the user's factors with the Supabase client and show enrolment when none is verified, else the challenge.
11. WHEN `admin.whoami` answers `ready` on the 404 page, THE Step_Up SHALL call `POST /api/admin/session` and reload without asking for a code.

### Requirement 7: Hidden from discovery

**User Story:** As the owner, I want admin URLs kept out of indexes, caches and links, so that crawlers and shared links never surface them.

#### Acceptance Criteria

1. THE app SHALL send `X-Robots-Tag: noindex, nofollow, noarchive` and `Cache-Control: no-store` on every `/admin` and `/api/admin` response.
2. THE `src/app/robots.ts` module SHALL disallow `/admin`.
3. THE `src/app/sitemap.ts` module SHALL list no admin URL.
4. THE app SHALL contain no link, button or navigation entry outside the console that points to `/admin`.
5. THE console pages SHALL carry a `robots` meta tag of `noindex, nofollow`.
6. THE e2e crawl test SHALL visit every public page and find no `/admin` link.

### Requirement 8: Admin procedures and rate limits

**User Story:** As the owner, I want every admin call checked on the server and rate-limited, so that a bug or a stolen session does limited harm.

#### Acceptance Criteria

1. THE `src/server/api/trpc.ts` module SHALL export `adminProcedure` (Staff or Super_Admin) and `superAdminProcedure` (Super_Admin only).
2. THE `adminProcedure` SHALL build on `publicProcedure` and SHALL answer a guest and a signed-out caller with `NOT_FOUND`, not with the link message.
3. EVERY route under `admin.*` SHALL use `adminProcedure` or `superAdminProcedure`, and no other router SHALL use either.
4. THE server SHALL rate-limit admin procedures through the `limits.admin` class in `src/server/api/rate-limit.ts` at 60 calls per minute per user.
5. WHEN the limit is hit, THE server SHALL answer `TOO_MANY_REQUESTS` with `retryAfterSeconds`.
6. THE admin procedures SHALL pass `ctx.adminRole` and `ctx.ownerId` to their handlers.
7. THE client SHALL perform no role check that the server does not repeat.

### Requirement 9: Audit log

**User Story:** As the owner, I want every admin change and every look at personal data recorded, so that misuse is traceable.

#### Acceptance Criteria

1. WHEN an admin procedure writes to the database, THE server SHALL insert an Admin_Audit row in the same transaction as the write.
2. WHEN an admin procedure calls an outside service (the Room Worker, the Supabase admin API, a payment provider), THE server SHALL insert one Admin_Audit row after the call with its result `ok` or `error`.
3. WHEN an admin procedure returns personal data about one user, THE server SHALL insert an Admin_Audit row with action `user.view`.
4. THE Admin_Audit row SHALL hold the time, actor id, actor role, action, target type, target id, a JSON detail and the request id.
5. THE action SHALL be one of the names in the `ADMIN_ACTIONS` list in `packages/shared/contract/api/admin.ts`.
6. THE database SHALL reject every update of an Admin_Audit row and every delete of a row younger than 365 days.
7. THE retention job in `src/server/retention.ts` SHALL delete Admin_Audit rows older than 365 days.

### Requirement 10: Proof

**User Story:** As the owner, I want the gate proven by tests, so that a refactor cannot open the console by accident.

#### Acceptance Criteria

1. THE tests SHALL prove, for every `admin.*` route in `routeContract` except `admin.whoami`, that a signed-out caller, a guest, a linked non-admin and a Listed_User below AAL2 each get `NOT_FOUND`.
2. THE tests SHALL prove that a Staff calling each `superAdminProcedure` route gets `NOT_FOUND`.
3. THE tests SHALL prove that a Staff whose TOTP is older than the Admin_Window gets `NOT_FOUND`.
4. THE tests SHALL prove that a revoked Staff gets `NOT_FOUND` on the next call.
5. THE tests SHALL prove that `admin.whoami` returns only `{ step: "verify" }` for a Listed_User below AAL2.
6. THE e2e test SHALL prove that `/admin` answers status 404 with the not-found page for a guest and a linked non-admin.
7. THE tests SHALL iterate `routeContract`, so that a new admin route without a gate fails the suite.

## Open questions

1. Should a Super_Admin also be able to grant `super_admin`? Recommended default: no; that role comes from env only.
2. Should failed access lock the account? Recommended default: no; log and rate-limit only, because a lock would reveal the route.
3. May a Staff reset their own lost factor? Recommended default: no; a Super_Admin resets it, and a Super_Admin resets their own in the Supabase dashboard.
4. How long is the audit log kept? Recommended default: 365 days.
