# home-legal-bottom design

In home-modes.tsx: the copy under the Daily Dig button changes from `LegalLinks className="min-[1180px]:invisible"` to `max-[1179px]:hidden min-[1180px]:invisible`. The bottom copy wrapper changes from `hidden px-6 pb-3 min-[1180px]:flex` to `flex` at every width, with px-3 pb-3 below 700, px-6 at 700+. Test: below 1180 exactly one visible legal nav, placed after the bottom billboard in DOM order; at 1180+ the bottom one is visible and the Daily one is invisible but present.
