# Partner page and applications (requirements)

Owner ask (2026-12-04): "Partner with us" opens `/sponsor`, so the first thing a brand sees is the player supporter tiers. Brands need their own page that explains crowdsourced drawn ads ("players draw your logo") and lets them apply on the web. Staff manage applications in the admin console.

## PA1 Partner page

1. `/partner` SHALL be a public page for brands, separate from `/sponsor`. `/sponsor` stays the player supporter page and SHALL NOT show the advertiser section.
2. The page SHALL lead with one headline and one line: brands get players to draw their ad. It SHALL show what a brand gets in at most 3 points: its name and link on the Request, its reference picture beside every canvas, and the winning drawings pinned on the public board.
3. It SHALL show 3 example Requests a brand could post (for example "Draw our logo", "Draw our mascot at the beach", "Draw your favourite drink in our cup") and a 3-step "How it works": apply, we set up your Request, players draw and vote.
4. Every "Partner with us" link (Board advertiser card, footer if present) SHALL go to `/partner`.
5. `/partner` SHALL be in the SEO route registry as indexable, with its own share card.

## PA2 Application form

1. The form SHALL ask for: brand name, contact name, work email, website (optional), what players should draw (at most 500 characters), and timing (as soon as possible, within a month, later). A required checkbox agrees to be contacted, linking the privacy policy.
2. Anyone can apply without signing in.
3. The server SHALL parse the input at the boundary, reject wrong types, trim text, and refuse a filled honeypot field without saying why.
4. The server SHALL rate-limit submissions per IP (at most 3 a day) and reject an exact repeat (same email and brand within 24 hours) as a success, without a second row.
5. On success the page SHALL show a plain thank-you with what happens next. Errors SHALL be plain sentences next to the field.
6. When the `partner_form` flag is off, the page SHALL show the email address instead of the form. The flag defaults to on.
7. A `partner_applied` analytics event SHALL fire on success, with no personal data.

## PA3 Admin console

1. Staff SHALL see a "Partners" section listing applications, newest first, with a count of new ones, a status filter, and search by brand or email.
2. Each application SHALL have a status: new, contacted, approved, declined, archived. Staff can change the status and keep a private note. Each change SHALL be written to the audit log with the staff member.
3. An approved application SHALL offer "Create a Request", which opens the existing Request form prefilled with the brand name, website and idea.
4. Only staff (`adminProcedure`) can read or change applications.

## PA4 Privacy and retention

1. Declined and archived applications SHALL be deleted 180 days after their last change, by the existing retention cron.
2. The privacy policy SHALL list partner applications: what is kept, why, and for how long.

## PA5 Proof

1. DB tests: submit, honeypot, rate limit, repeat, admin-only access, status change with audit row, retention.
2. Component tests for the form states. Shots of `/partner` at 390 and 1440 px and the admin list at 1440 px.
