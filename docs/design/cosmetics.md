# Cosmetics

Visual direction: Crayon World (`docs/design/prototypes/dir-2.html`). Every cosmetic looks like a kid drew it in crayon on lined paper: wobbly outlines, chunky pixels, wax-colour fills. Cosmetics change looks and sound only. None changes score, rarity or depth.

All names, brands and looks are original. No cosmetic uses real brands or third-party characters.

## 1. Naming voice

| Rule                                                     | Good                        | Bad                        |
| -------------------------------------------------------- | --------------------------- | -------------------------- |
| Kid-logic: name what a six-year-old would call it        | Big Spoon, Sandcastle Scoop | Rusty Spade, Bone Shovel   |
| Short: one to three words, say it out loud in one breath | Brrrt Hammer, Twirly Drill  | Pneumatic Excavation Unit  |
| Playful sound or silly word, never a spooky adjective    | Sockette, Squish, Crumbs    | Cursed Wraith, Grim Reaper |
| Cute first, creepy never. Dark mode adds glow, not gore  | Jack O'Lil                  | Haunted Pumpkin of Doom    |

Descriptions follow the same voice: plain, one line, drawable.

## 2. Starter set (free, owned by everyone)

| Kind      | Name         | Look                                                          | Notes                                                       |
| --------- | ------------ | ------------------------------------------------------------- | ----------------------------------------------------------- |
| Tool      | Wobble Spade | Orange crayon spade with a lopsided blade and a brown handle  | Hits with a soft "thup". Blade chips into three crumbs      |
| Character | Blobby       | White bedsheet ghost, two dot eyes, one wobbly smile, no arms | Floats with a slow bob. Neutral purple outline in dark mode |
| Pen       | Plain Crayon | Wax-blue trail, slightly uneven edge                          | No effects. Trail matches the chosen ink colour             |
| Frame     | Doodle Box   | Hand-drawn square border, one corner doubled over             | Same in light and dark mode                                 |

## 3. Points shop

### Price ladder

| Rarity    | Price range  | Rationale                                                               |
| --------- | ------------ | ----------------------------------------------------------------------- |
| Common    | 300 to 450   | About one or two good days of play. Static or single-trick art          |
| Rare      | 700 to 1100  | About a week of play. Has one extra animation beat                      |
| Epic      | 1500 to 2000 | Two to three weeks of play. Full animation set and a unique sound       |
| Legendary | 2500 to 3000 | A long streak. Multi-stage animation, a second colour pass in dark mode |

The daily points cap (A21) is the upper bound of how fast anyone can buy. Prices assume ordinary play stays well under it.

### Dig tools (6)

Block hit order: swing, hit, crack, break. The "End" column describes the break sprite after the last block of a dig.

| Name             | Look                                                                      | Hit quirk and sound word                                         | End (break)                                                     | Price | Rarity    |
| ---------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------- | ----- | --------- |
| Big Spoon        | Silver dinner spoon, crayon scribble shine, taped to a stick              | Scoops soil like ice cream. "Plink"                              | Bends into a U, then a question mark, then springs back         | 300   | Common    |
| Sandcastle Scoop | Red beach spade with a yellow handle and a tiny flag                      | Flips soil over its shoulder. "Fwump"                            | Flag snaps off and flutters down, blade splits into two halves  | 450   | Common    |
| Pointy Pete      | Pickaxe with a face: two dot eyes and a flat grin on the head             | Wedges in and wiggles free. "Tonk"                               | Pete's head pops off the handle and rolls, eyes spinning        | 800   | Rare      |
| Twirly Drill     | Pink spiral drill like a candy swirl                                      | Spins a hole and sprays crumbs sideways. "Zzzirrp"               | Spiral unwinds into a straight line and flops flat              | 1100  | Rare      |
| Brrrt Hammer     | Yellow jackhammer that shakes the whole sprite on every hit               | Rattles the screen one pixel per hit. "Brrrt-brrrt"              | Handle shakes loose, parts hop apart like popcorn               | 1900  | Epic      |
| Chonk Digger     | Fat toy digger truck, one wheel bigger than the other, crayon smoke puffs | Scoop arm bonks, bucket tips out a pile of soil. "Chunk-a-chunk" | Wheels roll off in opposite directions, truck sits on its belly | 2800  | Legendary |

### Characters (6)

Dig cheer is the reaction when a dig reaches a new depth record.

| Name        | Look                                                             | Personality quirk                                                 | Price | Rarity    |
| ----------- | ---------------------------------------------------------------- | ----------------------------------------------------------------- | ----- | --------- |
| Lil Cloud   | Small grey cloud with two blush spots, a tiny drizzle under it   | Rains a few drops when sad, sun peeks out on cheer                | 300   | Common    |
| Toast Ghost | Slice of toast with a ghost face and a butter-pat hat            | Pops up and down when happy. Gets a burnt corner when sad         | 400   | Common    |
| Teacup Boo  | Teapot-shaped ghost, spout for a nose, steam curl on top         | Steam whistles on cheer. Lid rattles when sad                     | 800   | Rare      |
| Sir Wiggles | Worm in a tiny top hat with a monocle drawn as a circle          | Tips the hat on cheer. Hat sinks down over his eyes when sad      | 1000  | Rare      |
| Mewsper     | Cat wearing a bedsheet with two ear points poking through        | Tail pokes out and flicks. Cheer: sheet flaps off and cat is smug | 1700  | Epic      |
| Big Bun     | Giant fluffy bunny ghost, stubby ears, always slightly too large | Hops on cheer and the ground shakes a pixel. Ears droop when sad  | 2600  | Legendary |

### Pens (4)

| Name         | Look of the trail                                                             | Price | Rarity    |
| ------------ | ----------------------------------------------------------------------------- | ----- | --------- |
| Crumbs       | Cookie crumbs drop off the stroke and fade after one second                   | 350   | Common    |
| Wobble Worm  | Stroke is a fat caterpillar that inches along, segments pulse                 | 800   | Rare      |
| Confetti Pop | Each stroke end pops a small burst of paper dots in the palette colours       | 1600  | Epic      |
| Glow Snail   | Slimy stroke with a slow shimmer that follows the line, tiny snail at the tip | 2500  | Legendary |

### Profile frames (4)

| Name            | Look                                                                        | Price | Rarity    |
| --------------- | --------------------------------------------------------------------------- | ----- | --------- |
| Washi Tape      | Four corners of striped tape holding the picture, one corner lifting        | 300   | Common    |
| Sticker Sheet   | Border of tiny stickers: star, heart, moon, smiley, each a different crayon | 700   | Rare      |
| Paw Prints      | Muddy paw prints walk around the frame and fade in a loop                   | 1400  | Epic      |
| Gold Star Chart | Teacher chart with a row of gold stars that fill in as the streak grows     | 2400  | Legendary |

## 4. Sponsor exclusives

One-off payments. A linked account is required. Refunds revoke the item (S32). Sponsor items use gold crayon and an animated sparkle, which no shop item has.

| Tier   | Name              | Kind      | Look                                                                  | Animation                                                                                                                   | Sponsor page copy                                               |
| ------ | ----------------- | --------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| SGD 5  | Gold Sticker Pack | Frame     | Frame of shiny gold star stickers, each with a white glint            | Glints sweep around the border every few seconds                                                                            | You get a gold star frame that twinkles on your profile.        |
| SGD 15 | Goldie            | Character | Blobby in a gold-foil sheet and a small paper crown, cheeks sparkling | Idle shimmer. Cheer: crown spins and confetti coins fall                                                                    | You get Goldie, a golden ghost with a crown and a coin shower.  |
| SGD 50 | The Golden Spoon  | Tool      | Huge gold spoon with a ribbon bow, rainbow wax shine along the bowl   | "Ding-a-ling" on each hit. Blocks turn into gold dust. At the end the spoon bends into a heart and blows a kiss of sparkles | You get The Golden Spoon, the shiniest digger in the graveyard. |

### Sponsor page pitch lines

| Use            | Line                                                                    |
| -------------- | ----------------------------------------------------------------------- |
| Page headline  | Help us keep the graveyard open. Get something shiny.                   |
| Subhead        | Sponsors fund the shovels. Everything here is just for looks.           |
| Tier nudge     | Pick a size. Every size sparkles.                                       |
| After purchase | Thanks. Your gold is already digging.                                   |
| Refund note    | Changed your mind? Refunds are easy, and the gold goes back in the box. |

## 5. Request rewards

Earned by drawing the winning entry for a Request from a fictional requester. They carry a small requester mark drawn as a crayon sticker.

| Requester            | Name           | Kind | Look                                                                    | Animation quirk                                                                                           |
| -------------------- | -------------- | ---- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Grave Grounds Coffee | Espresso Auger | Tool | Brown drill bit shaped like a coffee bean, a paper cup lid for a handle | Foams soil with each hit. "Shhhhk-glug". At the end the bit cracks open and releases a little steam heart |
| Bonebreak Bikes      | Spoke Pick     | Tool | Pickaxe whose head is a bike wheel with scribbled spokes and a bell     | Wheel spins on every hit. "Ting-ting". At the end the wheel pops off and wobbles away                     |
| Mothball Laundromat  | Suds Scoop     | Tool | Pale blue scoop with a soap bubble cluster and one stray sock           | Bubbles rise from each hit. "Blub-pop". At the end it bursts into bubbles and drops a clean sock          |

## 6. Seasonal Halloween set (dark mode)

Shown in the shop from October through early November. Items glow in pumpkin orange and Kiro purple (`#9046FF`). They stay owned after the season ends.

| Name            | Kind      | Look                                                                       | Animation                                                                    | Price | Rarity |
| --------------- | --------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ----- | ------ |
| Candy Corn Pick | Tool      | Pickaxe with a striped yellow, orange and white candy corn head            | Hits crunch like candy. "Crrrunch". At the end it shatters into sugar pieces | 1200  | Rare   |
| Jack O'Lil      | Character | Small pumpkin with a ghost sheet draped over, triangle eyes, a candle glow | Candle flame flickers. Cheer: the pumpkin grin widens and flame turns purple | 1600  | Epic   |
| Moonbeam Chalk  | Pen       | Pale purple chalk trail with tiny stars that float up and fade             | Stars drift toward the moon in the top corner of the canvas                  | 1500  | Epic   |

## 7. Asset notes

Format: PNG sprite sheets, transparent background, nearest-neighbour scaling, no anti-aliasing. Outlines wobble by hand. Each asset ships a light and a dark palette variant unless noted.

| Kind      | Size                                              | States                                     | Frames per state                         |
| --------- | ------------------------------------------------- | ------------------------------------------ | ---------------------------------------- |
| Tool      | 32x32 in play, 64x64 in shop preview              | idle, swing, hit, crack, break             | idle 2, swing 3, hit 2, crack 2, break 4 |
| Character | 32x32 in play, 64x64 in profile and cheer overlay | idle, happy, sad, dig cheer                | idle 2, happy 2, sad 2, dig cheer 4      |
| Pen       | 32x32 trail tile, 64x64 shop preview              | trail (one repeating tile or particle set) | trail 4, plus 1 stroke-end burst if used |
| Frame     | 64x64 corner and edge tiles, 9-slice              | static, plus animated overlay where listed | static 1, animated overlay 4             |

Tool break sprites need extra pieces: ship the broken parts as separate 16x16 sprites so the engine can scatter them.

Sound: each tool has one hit word and one break word, under 400 ms, with a mute that follows the global mute (A11). Respect reduced motion: swap animated states for the static hit frame and skip screen shake.

Colour: keep each cosmetic to the 16-colour palette (A10) plus gold, which is reserved for sponsor items.
