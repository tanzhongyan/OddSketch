/**
 * Points economy numbers. The server applies the caps in `earnPlayPoints`; the client only shows
 * them. Points never turn into money and are never sold on their own.
 */

/** Play points a player can earn in one UTC day across every play source; sponsor bonus, refunds and guest merges do not count. */
export const DAILY_POINTS_CAP = 1000;

/** In-match room points per ledger point, rounded down, so a long match cannot flood the ledger. */
export const ROOM_POINTS_RATE = 10;

/** Extra ledger points for the room winner: a reason to finish, too small to farm. */
export const ROOM_WIN_BONUS = 25;

/** Room ledger credit per UTC day, so rooms cannot crowd out the Daily. */
export const ROOM_POINTS_DAILY_MAX = 300;

/** Ledger points per counted Request vote, paid when the Request closes. */
export const VOTE_POINTS = 2;

/** Vote points per UTC day: voting pays, but too little to farm. */
export const VOTE_POINTS_DAILY_MAX = 40;

/** Power-up uses per UTC day across every mode, free grants included. */
export const POWERUP_DAILY_USES_MAX = 3;

/** Held stock per power-up, so nobody hoards a season's worth. */
export const POWERUP_HELD_MAX = 10;
