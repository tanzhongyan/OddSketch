# Requirements Document

## Introduction

Owner-only console pages (`/admin/staff`, `/admin/audit`, `/admin/payments`, `/admin/flags`) must answer a Staff user with the Plain_404 and HTTP status 404, while every admin page shares one loading screen. A loading screen starts the response with status 200, so the owner check must run before rendering, in Proxy (Next.js 16 docs, loading.js, "Status codes"). Proxy must stay fast and must not query the database, so the Admin_Cookie carries the admin's role.

Goals: one admin loading screen; a real 404 for Staff on Owner_Routes. Non-goals: gating every `/admin` path in Proxy (the admin layout already 404s non-admins; owner decision 2026-12-02). Anti-goals: a database read in Proxy; any change to console URLs.

Related specs: [admin-access](../admin-access/requirements.md) (Admin_Cookie, roles, Plain_404), [admin-console](../admin-console/requirements.md) (screens).

## Glossary

- **Owner_Route**: A path equal to `/admin/staff`, `/admin/audit`, `/admin/payments` or `/admin/flags`, or starting with one of them followed by `/`.
- **Admin_Cookie**, **Plain_404**, **Super_Admin**, **Staff**: as in admin-access.
- **Proxy**: `src/proxy.ts`, which runs before any page, layout or loading screen.

## Requirements

### Requirement 1: Role in the Admin_Cookie

**User Story:** As the owner, I want the admin cookie to say which role signed in, so that the owner check needs no database read.

#### Acceptance Criteria

1. WHEN the server issues an Admin_Cookie, THE SYSTEM SHALL sign the user id, TOTP time, expiry and role (`staff` or `super_admin`) with `ADMIN_SESSION_SECRET`.
2. IF a cookie's signature does not match, its role is not `staff` or `super_admin`, it has the wrong number of fields, or it has expired, THEN THE SYSTEM SHALL treat it as missing.
3. THE cookie sign and read functions SHALL not import the database client, so that Proxy can use them.

### Requirement 2: Owner_Route gate in Proxy

**User Story:** As the owner, I want staff to get a real 404 on my pages, so that the console does not reveal which owner pages exist.

#### Acceptance Criteria

1. WHEN a request for an Owner_Route has no valid Admin_Cookie, or a valid one whose role is not `super_admin`, THE Proxy SHALL answer with the Plain_404 and HTTP status 404.
2. WHEN a request for an Owner_Route has a valid Admin_Cookie with role `super_admin`, THE Proxy SHALL let it through unchanged, apart from the existing request id.
3. THE Proxy SHALL not read the database.
4. THE Proxy SHALL keep setting `x-request-id` on every response, the 404 included.

### Requirement 3: One loading screen

**User Story:** As an admin, I want every console page to show the same loading screen, so that pages feel instant.

#### Acceptance Criteria

1. THE SYSTEM SHALL have exactly one admin loading screen at `src/app/admin/loading.tsx`, covering every console page.
2. THE route groups `src/app/admin/(owner)` and `src/app/admin/(console)` SHALL not exist; every console page SHALL sit directly under `src/app/admin/`.
3. Console URLs SHALL not change.

### Requirement 4: Database check stays

**User Story:** As the owner, I want a demoted admin blocked at once, so that a cookie issued before the change grants nothing.

#### Acceptance Criteria

1. THE admin layout SHALL keep `requireAdmin` and each Owner_Route page SHALL keep `requireSuperAdmin`, both reading the role fresh from the database.
2. WHEN the cookie's role and the database role differ, THE database role SHALL decide what the page renders. A Staff promoted to Super_Admin SHALL reach Owner_Routes after their next admin sign-in.
