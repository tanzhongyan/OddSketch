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

const GENERATED_HANDLE = new RegExp(
  `^(?:${ADJECTIVES.join("|")}) (?:${NOUNS.join("|")}) [0-9]{4}$`,
);

/** True for a handle `generateHandle` could have made, so the player has not chosen a name. */
export function isGeneratedHandle(handle: string): boolean {
  return GENERATED_HANDLE.test(handle);
}

const STARTER_IDS = Object.values(STARTER_SET);
const STARTER_SQL = sql.join(
  STARTER_IDS.map((id) => sql`${id}`),
  sql`, `,
);

/**
 * Give the player the Starter_Set, owned and equipped, for every starter item in the catalogue.
 * Never replaces an item the player has already equipped.
 */
async function grantStarters(db: Db, playerId: string): Promise<void> {
  await db.execute(sql`
    insert into ${inventory} (player_id, cosmetic_id, source)
    select ${playerId}::uuid, ${cosmetics.id}, 'starter' from ${cosmetics}
    where ${cosmetics.id} in (${STARTER_SQL})
    on conflict do nothing`);
  await db.execute(sql`
    insert into ${playerEquipped} (player_id, kind, cosmetic_id)
    select ${playerId}::uuid, ${cosmetics.kind}, ${cosmetics.id} from ${cosmetics}
    where ${cosmetics.id} in (${STARTER_SQL})
    on conflict do nothing`);
}

/**
 * Create the player row on first sight with the Starter_Set, and fill `linked_provider` once
 * after linking. The row is keyed by the Supabase user id, so a guest who links keeps the same player.
 * Returns `merged` for a guest already merged into another player; that id must not play on.
 */
export async function ensurePlayer(db: Db, session: SessionUser): Promise<"ready" | "merged"> {
  const [existing] = await db
    .select({
      mergedInto: players.mergedInto,
      linkedProvider: players.linkedProvider,
      starterOwned: sql<number>`(select count(*)::int from ${inventory} where ${inventory.playerId} = ${session.id}::uuid and ${inventory.cosmeticId} in (${STARTER_SQL}))`,
      equippedCount: sql<number>`(select count(*)::int from ${playerEquipped} where ${playerEquipped.playerId} = ${session.id}::uuid)`,
    })
    .from(players)
    .where(eq(players.id, session.id));
  if (existing?.mergedInto) return "merged";

  let insertedNew = false;
  if (!existing) {
    const [inserted] = await db
      .insert(players)
      .values({
        id: session.id,
        handle: generateHandle(Math.random),
        linkedProvider: session.linked && session.provider ? session.provider : null,
      })
      .onConflictDoNothing({ target: players.id })
      .returning({ id: players.id });
    insertedNew = inserted !== undefined;
  }

  const hasAllStarters =
    existing !== undefined &&
    existing.starterOwned >= STARTER_IDS.length &&
    existing.equippedCount >= STARTER_IDS.length;
  if (!hasAllStarters) {
    await grantStarters(db, session.id);
  }

  if (session.linked && session.provider && !insertedNew && !existing?.linkedProvider) {
    await db
      .update(players)
      .set({ linkedProvider: session.provider })
      .where(and(eq(players.id, session.id), isNull(players.linkedProvider)));
  }
  return "ready";
}
