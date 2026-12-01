# Catalogue seed

The seed data of the `cosmetics` table: 46 items. The seed script inserts any missing id and never overwrites a row, so staff edits in the admin console survive a reseed. After the seed, the admin console is where the catalogue changes. Animation briefs, sprite sizes and the naming voice are in `docs/design/cosmetics.md`. Art lives in `public/cosmetics/<id>.svg`.

Columns: **Obtain** is how a player gets the item. **Stock** is the starting count for limited items. **Ends** is the last UTC day of sale. **Grants** is the free power-up each day (power-ups spec, Requirement 3).

## Rarity rules

| Rarity       | How it is sold                                                      | Price guide  |
| ------------ | ------------------------------------------------------------------- | ------------ |
| Common       | For points, no stock limit, no end date                             | 300 to 450   |
| Rare         | For points, no stock limit, no end date                             | 700 to 1100  |
| Epic         | For points, no stock limit, no end date                             | 1400 to 2200 |
| Limited      | For points, with a stock count and an end date                      | 1200 to 3000 |
| Unobtainable | Never for points: a sponsor tier, a Request prize or an event grant | none         |

The price guide is advice for staff; the server checks only that a price is a positive integer. A limited item that sells out or passes its end date can no longer be bought (S27). Owners keep it.

## Starter set

Owned and equipped by every player from the first visit. Never sold.

| Id             | Name         | Kind      | Rarity | Look                                              |
| -------------- | ------------ | --------- | ------ | ------------------------------------------------- |
| `wobble-spade` | Wobble Spade | tool      | common | Orange crayon spade with a lopsided blade         |
| `blobby`       | Blobby       | character | common | White bedsheet ghost with two dot eyes            |
| `plain-crayon` | Plain Crayon | pen       | common | Wax-blue trail with a slightly uneven edge        |
| `doodle-box`   | Doodle Box   | frame     | common | Hand-drawn square border, one corner doubled over |

## For points

| Id                 | Name             | Kind      | Rarity  | Price | Stock | Ends       | Grants       | Look                                                      |
| ------------------ | ---------------- | --------- | ------- | ----- | ----- | ---------- | ------------ | --------------------------------------------------------- |
| `big-spoon`        | Big Spoon        | tool      | common  | 300   |       |            |              | Silver dinner spoon taped to a stick                      |
| `duck-scoop`       | Duck Scoop       | tool      | common  | 400   |       |            |              | Yellow rubber-duck scoop that squeaks on each hit         |
| `sandcastle-scoop` | Sandcastle Scoop | tool      | common  | 450   |       |            |              | Red beach spade with a tiny flag                          |
| `pointy-pete`      | Pointy Pete      | tool      | rare    | 800   |       |            |              | Pickaxe with a face on its head                           |
| `twirly-drill`     | Twirly Drill     | tool      | rare    | 1100  |       |            |              | Pink spiral drill like a candy swirl                      |
| `map-trowel`       | Map Trowel       | tool      | epic    | 1800  |       |            | `hint`       | Trowel with a treasure map taped on, a red X on the blade |
| `brrrt-hammer`     | Brrrt Hammer     | tool      | epic    | 1900  |       |            |              | Yellow jackhammer that shakes on every hit                |
| `chonk-digger`     | Chonk Digger     | tool      | limited | 2800  | 250   | 2027-01-31 |              | Fat toy digger truck with one big wheel                   |
| `moon-rock-pick`   | Moon Rock Pick   | tool      | limited | 2600  | 200   | 2027-01-31 |              | Grey pickaxe with a cratered moon-rock head               |
| `candy-corn-pick`  | Candy Corn Pick  | tool      | limited | 1200  | 500   | 2027-10-31 |              | Pickaxe with a striped candy corn head                    |
| `lil-cloud`        | Lil Cloud        | character | common  | 300   |       |            |              | Small grey cloud with blush spots                         |
| `sock-puppet`      | Sock Puppet      | character | common  | 350   |       |            |              | Striped sock with button eyes and a felt tongue           |
| `toast-ghost`      | Toast Ghost      | character | common  | 400   |       |            |              | Slice of toast with a ghost face                          |
| `teacup-boo`       | Teacup Boo       | character | rare    | 800   |       |            |              | Teapot-shaped ghost with a steam curl                     |
| `sir-wiggles`      | Sir Wiggles      | character | rare    | 1000  |       |            |              | Worm in a tiny top hat                                    |
| `mewsper`          | Mewsper          | character | epic    | 1700  |       |            |              | Cat in a bedsheet with ear points                         |
| `peekaboo-owl`     | Peekaboo Owl     | character | epic    | 2200  |       |            | `peek`       | Owl in a bedsheet, one eye hole bigger than the other     |
| `big-bun`          | Big Bun          | character | limited | 2600  | 250   | 2027-01-31 |              | Giant fluffy bunny ghost                                  |
| `lantern-lou`      | Lantern Lou      | character | limited | 3000  | 150   | 2027-01-31 | `peek`       | Little ghost holding a paper lantern that glows           |
| `jack-o-lil`       | Jack O'Lil       | character | limited | 1600  | 300   | 2027-10-31 |              | Small pumpkin under a ghost sheet                         |
| `crumbs`           | Crumbs           | pen       | common  | 350   |       |            |              | Cookie crumbs drop off the stroke                         |
| `rainbow-smear`    | Rainbow Smear    | pen       | rare    | 750   |       |            |              | Stroke that shifts through the palette like a wet rainbow |
| `wobble-worm`      | Wobble Worm      | pen       | rare    | 800   |       |            |              | Stroke is a fat caterpillar                               |
| `hourglass-pencil` | Hourglass Pencil | pen       | rare    | 900   |       |            | `extra_time` | Trail of falling sand dots                                |
| `confetti-pop`     | Confetti Pop     | pen       | epic    | 1600  |       |            |              | Stroke ends pop paper dots                                |
| `comet-crayon`     | Comet Crayon     | pen       | limited | 2000  | 400   | 2027-01-31 |              | Stroke with a short glowing tail of stars                 |
| `glow-snail`       | Glow Snail       | pen       | limited | 2500  | 300   | 2027-01-31 |              | Slimy shimmering stroke with a snail at the tip           |
| `moonbeam-chalk`   | Moonbeam Chalk   | pen       | limited | 1500  | 400   | 2027-10-31 |              | Pale purple chalk trail with floating stars               |
| `washi-tape`       | Washi Tape       | frame     | common  | 300   |       |            |              | Four corners of striped tape                              |
| `crust-frame`      | Crust Frame      | frame     | common  | 350   |       |            |              | Pizza-crust border with a few pepperoni dots              |
| `sticker-sheet`    | Sticker Sheet    | frame     | rare    | 700   |       |            |              | Border of tiny stickers                                   |
| `keyhole-frame`    | Keyhole Frame    | frame     | rare    | 900   |       |            |              | Old door with a keyhole you peek through                  |
| `paw-prints`       | Paw Prints       | frame     | epic    | 1400  |       |            |              | Muddy paw prints walking around the frame                 |
| `party-streamers`  | Party Streamers  | frame     | epic    | 1500  |       |            |              | Paper streamers and a party hat on one corner             |
| `gold-star-chart`  | Gold Star Chart  | frame     | limited | 2400  | 300   | 2027-01-31 |              | Teacher chart of gold stars that fill with the streak     |

## Unobtainable

| Id                  | Name              | Kind      | Obtain  | Detail                                         | Look                                              |
| ------------------- | ----------------- | --------- | ------- | ---------------------------------------------- | ------------------------------------------------- |
| `gold-sticker-pack` | Gold Sticker Pack | frame     | sponsor | tier `sgd-5`                                   | Frame of shiny gold star stickers                 |
| `goldie`            | Goldie            | character | sponsor | tier `sgd-15`                                  | Blobby in a gold-foil sheet and a paper crown     |
| `golden-spoon`      | The Golden Spoon  | tool      | sponsor | tier `sgd-50`                                  | Huge gold spoon with a ribbon bow                 |
| `espresso-auger`    | Espresso Auger    | tool      | request | Grave Grounds Coffee's Request                 | Coffee-bean drill bit with a cup-lid handle       |
| `spoke-pick`        | Spoke Pick        | tool      | request | Bonebreak Bikes' Request                       | Pickaxe with a bike-wheel head                    |
| `suds-scoop`        | Suds Scoop        | tool      | request | Mothball Laundromat's Request                  | Pale blue scoop with soap bubbles                 |
| `playtester-ribbon` | Playtester Ribbon | frame     | event   | Staff grant it to playtesters from the console | Rosette ribbon with a crayon "I dug first" scrawl |

## Count

| Kind       | Items |
| ---------- | ----- |
| Tools      | 15    |
| Characters | 12    |
| Pens       | 9     |
| Frames     | 10    |
| Total      | 46    |
