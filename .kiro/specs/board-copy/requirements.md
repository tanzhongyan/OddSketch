# Board page copy and advertiser call to action (requirements)

Owner ask (2026-12-03): the draw (Board) page has too many small words. Use fewer, bigger words and make it obvious how an advertiser can work with us. Repro on 2026-12-04: 91 words in 7 blocks, no advertiser CTA (only a billboard linking to supporter gifts), and mobile copy that says "Hover or tab".

## Requirements

1. Each Board page (`/board`, `/board/<campaign>`, draw, vote) SHALL lead with one headline (at most 8 words) and one line of copy (at most 20 words), at the display and body-large type sizes from tokens.
2. Rules and details SHALL move into a collapsed "How it works" (at most 4 short steps).
3. Every Board page SHALL show one advertiser card: "Put your brand on the board", one line on what an advertiser gets, and a "Partner with us" button. It goes to `/sponsor` with an advertiser section, or a `mailto:` from `site.contactEmail`; use `/sponsor` if it exists.
4. Copy SHALL use touch-neutral wording ("Tap or click") and never "hover" on mobile.
5. Shots at 390 and 1440 px before and after; word count per page recorded in the ticket.
