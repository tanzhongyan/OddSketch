import { and, eq, isNull, sql } from "drizzle-orm";
import { STARTER_SET } from "~/features/cosmetics";
import type { Db } from "~/server/db";
import { cosmetics, inventory, playerEquipped, players } from "~/server/db/schema";
import type { SessionUser } from "./index";

const ADJECTIVES = [
  "Moody",
  "Sleepy",
  "Brave",
  "Gentle",
  "Sneaky",
  "Dizzy",
  "Clever",
  "Grumpy",
  "Jolly",
  "Lazy",
  "Mighty",
  "Quiet",
  "Rusty",
  "Shy",
  "Silly",
  "Tiny",
  "Wobbly",
  "Zesty",
  "Breezy",
  "Crafty",
  "Fuzzy",
  "Ghostly",
  "Misty",
  "Spooky",
];

const NOUNS = [
  "Teapot",
  "Otter",
  "Lantern",
  "Pickle",
  "Comet",
  "Walrus",
  "Kettle",
  "Badger",
  "Raven",
  "Pebble",
  "Turnip",
  "Falcon",
  "Mitten",
  "Pretzel",
  "Biscuit",
  "Anchor",
  "Dumpling",
  "Hedgehog",
  "Marble",
  "Pancake",
  "Scarecrow",
  "Thimble",
  "Waffle",
  "Yeti",
];

/** Handles already written by this process. Capped so the set cannot grow without limit. */
const SEEN_CAP = 10_000;
const seenIds = new Set<string>();

const pick = (list: readonly string[], random: () => number): string => {
  const index = Math.min(list.length - 1, Math.floor(random() * list.length));
  return list[index] ?? "";
};

/** A display handle such as "Moody Teapot 4821". `random` returns values in [0, 1). */
export function generateHandle(random: () => number): string {
  const adjective = pick(ADJECTIVES, random);
  const noun = pick(NOUNS, random);
  const digits = String(Math.floor(random() * 10_000)).padStart(4, "0");
  return `${adjective} ${noun} ${digits}`;
}

const STARTER_IDS = Object.values(STARTER_SET);

/**
 * Give the player the Starter_Set, owned and equipped, for every starter item in the catalogue.
 * Never replaces an item the player has already equipped.
 */
async function grantStarters(db: Db, playerId: string): Promise<void> {
  const starterIds = sql.join(
    STARTER_IDS.map((id) => sql`${id}`),
    sql`, `,
  );
  await db.execute(sql`
    insert into ${inventory} (player_id, cosmetic_id, source)
    select ${playerId}::uuid, ${cosmetics.id}, 'starter' from ${cosmetics}
    where ${cosmetics.id} in (${starterIds})
    on conflict do nothing`);
  await db.execute(sql`
    insert into ${playerEquipped} (player_id, kind, cosmetic_id)
    select ${playerId}::uuid, ${cosmetics.kind}, ${cosmetics.id} from ${cosmetics}
    where ${cosmetics.id} in (${starterIds})
    on conflict do nothing`);
}

/**
 * Create the player row on first sight with the Starter_Set, and fill `linked_provider` once
 * after linking. The row is keyed by the Supabase user id, so a guest who links keeps the same player.
 */
export async function ensurePlayer(db: Db, session: SessionUser): Promise<void> {
  if (!seenIds.has(session.id)) {
    if (seenIds.size >= SEEN_CAP) seenIds.clear();
    await db
      .insert(players)
      .values({ id: session.id, handle: generateHandle(Math.random), linkedProvider: null })
      .onConflictDoNothing({ target: players.id });
    await grantStarters(db, session.id);
    seenIds.add(session.id);
  }

  if (session.linked && session.provider) {
    await db
      .update(players)
      .set({ linkedProvider: session.provider })
      .where(and(eq(players.id, session.id), isNull(players.linkedProvider)));
  }
}
