# Requirements Document

## Introduction

Nobody can sign up as an admin. Admin access comes only from an allowlist table of approved Supabase users with roles. The table is changed by a command-line script or a migration, never from the app. Admins sign in through the normal Supabase Auth login, then the server checks the allowlist and a second factor. Anyone not on the list sees a plain 404 for every admin page and procedure. Admin pages are kept out of search indexes and out of the app's links.

Until the allowlist and TOTP gate exist on the server, the frontend serves a plain 404 at `/admin` and links to it nowhere. The backend gate arrives with the next contract ticket (FEAT-002), and the page is re-enabled behind `adminProcedure` then.

This spec covers access only. The screens are in [admin-console](../admin-console/requirements.md).

Related specs: [platform](../platform/requirements.md) (auth states T3 and T3b), [fe-be-contract](../fe-be-contract/requirements.md) (ownership).

## Glossary

- **Admin_Allowlist**: The table `admin_allowlist` with user id, role, added time and added-by.
- **Admin_Role**: One of `staff` or `super_admin`, read from the Admin_Allowlist.
- **Staff**: A user with the `staff` role. Reads analytics and moderates.
- **Super_Admin**: A user with the `super_admin` role. Has Staff rights plus the audit log and payment reconciliation views.
- **Allowlist_CLI**: The script `scripts/admin-allowlist.ts` with commands `add`, `remove`, `list` and `seed`.
- **AAL2**: Supabase authenticator assurance level 2, reached after a TOTP second factor.
- **Admin_Audit**: The table `admin_audit` with actor, action, target, result and time.

## Requirements

### Requirement 1: Allowlist as the only source of admin rights

**User Story:** As the owner, I want admin rights to exist only in one server-side table, so that no sign-up, token claim or UI action can create an admin.

#### Acceptance Criteria

1. THE Admin_Allowlist SHALL be the only source of an Admin_Role.
2. THE server SHALL read the Admin_Role from the database on each admin request and SHALL ignore any role in token claims, `user_metadata` or `app_metadata`.
3. THE Allowlist_CLI SHALL be the only way to add or remove an Admin_Allowlist row, apart from a migration, and the app SHALL contain no route, procedure or page that writes the table.
4. WHEN the Allowlist_CLI runs `seed`, THE Allowlist_CLI SHALL insert the user id in `SUPER_ADMIN_USER_ID` with the role `super_admin` and insert nothing when the variable is unset.
5. THE Allowlist_CLI SHALL write an Admin_Audit row for each change, with the actor `cli`.
6. THE Admin_Allowlist SHALL have row-level security on with no public policy (TRACKER T6).
7. THE server SHALL refuse an Admin_Role for an anonymous Supabase user, even if its id is listed.
8. THE `src/server/auth/index.ts` SHALL compute the admin role only from the Admin_Allowlist, and no environment variable SHALL list admin user ids.

### Requirement 2: Sign-in and second factor

**User Story:** As an admin, I want the usual login plus a second factor, so that a stolen password is not enough.

#### Acceptance Criteria

1. THE admin sign-in SHALL be the same Supabase Auth login that players use, and the app SHALL have no separate admin login page or form.
2. WHEN a listed user at assurance level 1 opens an admin page, THE server SHALL show the TOTP enrolment page if no factor exists, or the TOTP challenge page if one does.
3. THE server SHALL grant access to an admin page or procedure only WHEN the verified token carries AAL2 and the user is on the Admin_Allowlist.
4. IF the token is below AAL2, THEN every admin procedure SHALL answer as if the route does not exist (error code `NOT_FOUND`).
5. THE admin session SHALL end after 8 hours, requiring a new second-factor check.

### Requirement 3: Plain 404 for everyone else

**User Story:** As the owner, I want the admin area to look like it does not exist, so that attackers learn nothing from probing.

#### Acceptance Criteria

1. IF the visitor is signed out, anonymous or not on the Admin_Allowlist, THEN every `/admin` page SHALL answer with the same plain 404 page as any unknown URL.
2. IF the caller is not an admin, THEN every admin procedure SHALL return `NOT_FOUND` and not `UNAUTHORIZED` or `FORBIDDEN`.
3. THE 404 response for a listed user and for an unlisted user on an unknown admin path SHALL not differ in body or status.
4. THE server SHALL log each failed admin access as a JSON line and an Admin_Audit row with the user id if known, and SHALL not reveal the reason to the caller.

### Requirement 4: Hidden from discovery

**User Story:** As the owner, I want admin routes kept out of indexes and links, so that they are not found by crawlers.

#### Acceptance Criteria

1. THE app SHALL send `X-Robots-Tag: noindex, nofollow, noarchive` and `Cache-Control: no-store` on every `/admin` response.
2. THE `src/app/robots.ts` SHALL disallow `/admin`.
3. THE `src/app/sitemap.ts` SHALL list no admin URL.
4. THE app SHALL contain no link, button or navigation entry that points to `/admin`.
5. THE admin pages SHALL carry a `robots` meta tag of `noindex, nofollow`.
6. THE e2e test SHALL crawl the public pages and find no `/admin` URL.

### Requirement 5: Procedures, limits and audit

**User Story:** As the owner, I want every admin call checked on the server, rate-limited and recorded, so that misuse is stoppable and traceable.

#### Acceptance Criteria

1. THE server SHALL define `adminProcedure` (Staff or Super_Admin) and `superAdminProcedure` (Super_Admin only), and every admin route SHALL use one of them.
2. THE client SHALL perform no role check that the server does not repeat.
3. THE server SHALL rate-limit admin procedures to 60 calls per minute per user using `src/server/api/rate-limit.ts`.
4. WHEN an admin procedure writes data, THE server SHALL write an Admin_Audit row in the same transaction with the actor, the action, the target id and the result.
5. WHEN an admin procedure reads personal data about one user, THE server SHALL write an Admin_Audit row.
6. THE tests SHALL prove for each admin procedure that a guest, a linked non-admin, a listed user at AAL1 and a Staff user calling a Super_Admin procedure all receive `NOT_FOUND`.
7. THE Admin_Audit rows SHALL be append-only and kept 1 year.

## Open questions

1. How long is an admin session? Recommended default: 8 hours.
2. Is TOTP the only second factor? Recommended default: yes, as Supabase supports it without an extra service.
3. Should failed access attempts lock the user? Recommended default: no lock; log and rate-limit only, because a lock would reveal the route.
