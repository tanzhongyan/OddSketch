# Prompt themes for the Daily Dig

Content that feeds `requirements.md` and `design.md` of this spec (TRACKER T13: many small themed prompts of 5 to 12 DoodleNet classes, rotated daily; shapes and risky classes allowed, only abstract or vague classes excluded). The shipped data module is `src/features/daily-dig/themes.ts` (planned); this file is the source it is generated from and the tests in `tasks.md` check it against.

Quick, Draw! data CC BY 4.0. Class labels come from the DoodleNet `class_names.txt` (345 raw labels). Credit line to show in the app footer and the submission: "Quick, Draw! data CC BY 4.0" (Google Creative Lab, https://github.com/googlecreativelab/quickdraw-dataset).

How to read this file: difficulty tags, confusable groups and the ghost/daily flags are judgement from shape similarity, UNVERIFIED against data (no public per-class accuracy exists). Spike S1 (200 team doodles) is the point to re-tag any theme where top-1 fails more than half the time. Every theme was machine-checked: all labels exist in the 345, none is on the exclude list, 5 to 12 classes, no duplicates, and no confusable group is split (a set that holds two or more members of a group holds the whole group).

## 0. Exclude list (17, unchanged)

Per user direction. I kept it as given; no additions or removals.

| Class                   | Reason                           |
| ----------------------- | -------------------------------- |
| animal_migration        | abstract concept                 |
| camouflage              | a pattern, not an object         |
| spreadsheet             | grid, no single shape            |
| calendar                | grid, no single shape            |
| passport                | plain rectangle                  |
| postcard                | plain rectangle                  |
| map                     | abstract                         |
| power_outlet            | tiny detail                      |
| stitches                | texture                          |
| hurricane               | spiral, reads as tornado         |
| cooler                  | plain box                        |
| yoga                    | needs a posed figure             |
| hospital                | building with no signature shape |
| The_Great_Wall_of_China | ambiguous landmark               |
| The_Mona_Lisa           | portrait, too slow               |
| wheel                   | partial object                   |
| face                    | vague, clashes with smiley_face  |

Note: the 17 are still CNN outputs. If the CNN answers one of them, it is off-category and scores 0 (S6) unless a theme lists it, which none does.

## 1. Themes (65)

Columns: `Use` D = daily prompt only, DG = daily prompt and also good for a Ghost Room turn (section 3). Difficulty is for a 20 s sketch. `n` = class count.

| #   | id            | mood   | Prompt shown to player          | Classes (raw labels)                                                                                     | n   | Diff   | Use | Note                                                                                                       |
| --- | ------------- | ------ | ------------------------------- | -------------------------------------------------------------------------------------------------------- | --- | ------ | --- | ---------------------------------------------------------------------------------------------------------- |
| 1   | spk-storm     | spooky | Stormy night out there          | moon, star, lightning, cloud, tornado, rain, mountain, tree                                              | 8   | easy   | DG  | cloud/tornado/rain kept together                                                                           |
| 2   | spk-witch     | spooky | What's in the witch's cupboard? | broom, mushroom, cat, owl, hat, hourglass, key, teapot, spider                                           | 9   | easy   | DG  |                                                                                                            |
| 3   | spk-wings     | spooky | Something that moves at night   | bat, owl, flying_saucer, butterfly, dragon, angel, snake, mosquito, bee, ant, spider                     | 11  | medium | D   | bee/ant/mosquito/spider group forced in; bat may be drawn as baseball bat (scores 0)                       |
| 4   | spk-crawl     | spooky | Creepy-crawlies                 | spider, ant, bee, mosquito, scorpion, crab, lobster, snail, snake                                        | 9   | hard   | D   | two confusable groups (bugs; crab/lobster/scorpion)                                                        |
| 5   | spk-light     | spooky | A light in the dark             | candle, lantern, flashlight, light_bulb, floor_lamp, chandelier, campfire, moon                          | 8   | hard   | D   | five light sources look alike; whole group in set                                                          |
| 6   | spk-place     | spooky | Somewhere you would not sleep   | house, barn, church, castle, lighthouse, door, stairs, fence                                             | 8   | medium | D   | house/barn/church/castle group kept whole                                                                  |
| 7   | spk-myth      | spooky | Not of this world               | dragon, angel, mermaid, flying_saucer, broom, crown, sword, hourglass                                    | 8   | medium | D   | sword group (saw/knife/axe/hammer) is outside the set, so sword may be read as one of them; accept as miss |
| 8   | spk-bones     | spooky | Something bony or squishy       | skull, brain, tooth, eye, ear, bandage, syringe, stethoscope                                             | 8   | medium | D   | eye alone from the face group, so no face-part clash                                                       |
| 9   | spk-dressup   | spooky | Costume party                   | crown, hat, bowtie, eyeglasses, moustache, beard, goatee, helmet                                         | 8   | medium | D   | beard/goatee/moustache kept together; the three are a coin flip for the CNN                                |
| 10  | spk-grave     | spooky | Midnight in the yard            | shovel, rake, ladder, stairs, fence, door, bucket                                                        | 7   | medium | D   | ladder/stairs both in                                                                                      |
| 11  | spk-bump      | spooky | Things that go bump             | door, bed, chair, couch, bench, table, dresser, fireplace                                                | 8   | hard   | D   | five-piece furniture group kept whole                                                                      |
| 12  | spk-trick     | spooky | Trick or treat haul             | lollipop, cookie, donut, ice_cream, popsicle, cake, birthday_cake, peanut                                | 8   | easy   | DG  | cake/birthday_cake kept together                                                                           |
| 13  | ani-barn      | cosy   | Down on the farm                | cow, pig, sheep, horse, duck, rabbit, barn, tractor                                                      | 8   | easy   | DG  |                                                                                                            |
| 14  | ani-safari    | silly  | Safari snapshot                 | lion, tiger, cat, elephant, giraffe, zebra, monkey, rhinoceros, crocodile                                | 9   | easy   | DG  | lion/tiger/cat kept together                                                                               |
| 15  | ani-sea       | trivia | Splash! Something from the sea  | shark, dolphin, whale, fish, octopus, sea_turtle, snorkel                                                | 7   | medium | D   | shark/dolphin/whale/fish group; in 20 s they read alike                                                    |
| 16  | ani-bird      | trivia | Birds of a feather              | bird, parrot, owl, flamingo, swan, duck, penguin, feather, butterfly                                     | 9   | hard   | D   | seven bird classes; whole group in set                                                                     |
| 17  | ani-cuddly    | cosy   | Something to cuddle             | bear, panda, teddy-bear, pillow, sheep, kangaroo, hedgehog, pig                                          | 8   | easy   | DG  | bear/panda kept together                                                                                   |
| 18  | ani-pets      | silly  | Furry friends                   | dog, cat, lion, tiger, mouse, rabbit, squirrel, raccoon                                                  | 8   | easy   | DG  | mouse is the animal, not the computer mouse                                                                |
| 19  | fud-fruit     | cosy   | Fruit bowl                      | apple, pear, onion, banana, pineapple, strawberry, watermelon, grapes, blueberry, blackberry, peas       | 11  | medium | D   | pear/apple/onion and berry/grape/pea clusters both kept whole                                              |
| 20  | fud-veg       | cosy   | From the veg patch              | carrot, broccoli, asparagus, string_bean, potato, onion, mushroom, peanut                                | 8   | medium | D   | broccoli/asparagus/string_bean kept together                                                               |
| 21  | fud-fast      | silly  | Lunch run                       | pizza, sandwich, hamburger, hot_dog, bread, steak, cookie                                                | 7   | easy   | DG  | four fast foods kept together                                                                              |
| 22  | fud-sweet     | cosy   | Sweet tooth                     | cake, birthday_cake, cookie, donut, ice_cream, lollipop, popsicle, strawberry                            | 8   | easy   | DG  | cake/birthday_cake kept together                                                                           |
| 23  | fud-breakfast | cosy   | Breakfast table                 | bread, toaster, coffee_cup, cup, mug, teapot, spoon, fork, frying_pan                                    | 9   | medium | D   | cup/mug/coffee_cup identical shape; whole group in set                                                     |
| 24  | fud-appl      | trivia | Kitchen giants                  | stove, oven, microwave, dishwasher, washing_machine, toaster, sink                                       | 7   | hard   | D   | five appliance boxes kept together; sink also sits in the bath group (alone, so fine)                      |
| 25  | fud-cheers    | silly  | Raise a glass                   | wine_bottle, wine_glass, bottlecap, cup, mug, coffee_cup, teapot                                         | 7   | medium | D   | alcohol items; check store/age rating                                                                      |
| 26  | veh-jam       | trivia | Rush hour                       | car, bus, school_bus, truck, pickup_truck, van, firetruck, ambulance, police_car                         | 9   | hard   | D   | nine boxy vehicles; the unfairest set, daily only                                                          |
| 27  | veh-emerg     | trivia | Sirens!                         | firetruck, ambulance, police_car, truck, pickup_truck, van, car, fire_hydrant, helicopter, traffic_light | 10  | hard   | D   | seven-vehicle group forced in                                                                              |
| 28  | veh-air       | silly  | Up, up and away                 | airplane, helicopter, flying_saucer, hot_air_balloon, parachute, rainbow, cloud                          | 7   | medium | DG  | airplane/helicopter/flying_saucer kept together                                                            |
| 29  | veh-water     | trivia | On the water                    | sailboat, speedboat, canoe, cruise_ship, aircraft_carrier, submarine, ocean, lighthouse                  | 8   | medium | D   | three-boat group kept whole; ship hulls look alike                                                         |
| 30  | veh-roll      | silly  | Things that roll                | bicycle, motorbike, skateboard, rollerskates, tractor, train, bulldozer, roller_coaster                  | 8   | medium | DG  | bicycle/motorbike kept together                                                                            |
| 31  | tls-box       | trivia | Toolbox                         | drill, pliers, scissors, screwdriver, nail, paint_can, paintbrush, shovel, rake, anvil                   | 10  | medium | D   | pliers/scissors kept together; paintbrush alone from the thin-stick group                                  |
| 32  | tls-sharp     | trivia | Handle with care                | knife, saw, sword, axe, hammer, screwdriver, nail, anvil, drill                                          | 9   | hard   | D   | five handled tools kept together; weapon theme, mark 'allowed' by user                                     |
| 33  | tls-shed      | cosy   | In the garden shed              | shovel, rake, garden_hose, bucket, basket, vase, umbrella, paint_can                                     | 8   | easy   | DG  |                                                                                                            |
| 34  | nat-green     | cosy   | Something green                 | tree, palm_tree, bush, grass, cactus, house_plant, leaf, mushroom                                        | 8   | hard   | D   | five green-cluster group kept whole                                                                        |
| 35  | nat-sky       | cosy   | Sparkle in the sky              | sun, star, snowflake, flower, moon, rainbow, lightning                                                   | 7   | medium | DG  | sun/star/snowflake/flower kept together; sun may read as circle                                            |
| 36  | nat-weather   | trivia | Weather report                  | umbrella, rain, cloud, tornado, rainbow, lightning, snowman                                              | 7   | easy   | DG  | cloud/tornado/rain kept together                                                                           |
| 37  | nat-wild      | cosy   | Out in the wild                 | mountain, campfire, leaf, feather, rainbow, mushroom, snail, squirrel                                    | 8   | easy   | DG  |                                                                                                            |
| 38  | nat-water     | trivia | By the water                    | beach, ocean, river, pond, lighthouse, snorkel, diving_board, waterslide                                 | 8   | hard   | D   | four water scenes look alike; whole group in set                                                           |
| 39  | nat-camp      | cosy   | Camping trip                    | tent, campfire, backpack, sleeping_bag, flashlight, compass, binoculars, mountain                        | 8   | medium | DG  |                                                                                                            |
| 40  | mus-strings   | trivia | Strings and keys                | violin, cello, guitar, harp, piano                                                                       | 5   | hard   | D   | violin/cello/guitar kept together                                                                          |
| 41  | mus-brass     | trivia | Blow your own horn              | trumpet, trombone, clarinet, saxophone, megaphone, microphone, headphones                                | 7   | hard   | D   | four tube instruments kept together                                                                        |
| 42  | mus-loud      | silly  | Turn it up                      | radio, stereo, headphones, microphone, megaphone, drums, guitar, violin, cello                           | 9   | medium | DG  | radio/stereo and violin/cello/guitar kept together                                                         |
| 43  | tec-screen    | trivia | Screen time                     | television, computer, laptop, cell_phone, telephone, remote_control, camera, keyboard                    | 8   | hard   | D   | six screen/rectangle classes kept together                                                                 |
| 44  | tec-time      | trivia | Tick tock                       | clock, alarm_clock, wristwatch, hourglass, bracelet                                                      | 5   | easy   | DG  | clock/alarm_clock/wristwatch kept together; only five classes                                              |
| 45  | tec-sticks    | trivia | Small and stick-like            | pencil, crayon, marker, paintbrush, matches, lighter, eraser, paper_clip, book, envelope                 | 10  | hard   | D   | six thin sticks kept whole; fire items allowed by user                                                     |
| 46  | tec-desk      | cosy   | Desk drawer                     | envelope, book, paper_clip, eraser, calculator, scissors, pliers, key                                    | 8   | medium | D   | scissors/pliers and envelope/book kept together                                                            |
| 47  | bdy-face      | silly  | Funny face                      | smiley_face, eye, mouth, nose, ear, moustache, beard, goatee, eyeglasses, tooth                          | 10  | medium | DG  | smiley_face/eye/mouth/nose and facial hair groups kept whole                                               |
| 48  | bdy-limbs     | trivia | Head to toe                     | hand, finger, foot, toe, arm, leg, elbow, knee                                                           | 8   | hard   | D   | eight overlapping body parts kept whole; consider drop from daily                                          |
| 49  | bdy-doc       | trivia | Check-up                        | stethoscope, syringe, bandage, toothbrush, toothpaste, tooth, eyeglasses, brain                          | 8   | medium | D   |                                                                                                            |
| 50  | bdy-bath      | silly  | In the bathroom                 | toilet, bathtub, hot_tub, pool, sink, toothbrush, toothpaste, lipstick                                   | 8   | medium | DG  | bathtub/hot_tub/pool/sink kept together                                                                    |
| 51  | bdy-pool      | silly  | Pool party                      | pool, hot_tub, bathtub, sink, diving_board, waterslide, snorkel                                          | 7   | medium | D   | water container group kept whole                                                                           |
| 52  | wea-wash      | silly  | Laundry day                     | t-shirt, sweater, jacket, pants, shorts, sock, shoe, flip_flops, underwear, belt                         | 10  | hard   | D   | two clothing groups kept whole                                                                             |
| 53  | wea-bling     | cosy   | Dress to impress                | crown, necklace, bracelet, bowtie, lipstick, eyeglasses, purse, hat, belt                                | 9   | medium | DG  |                                                                                                            |
| 54  | plc-skyline   | trivia | Around the world                | skyscraper, bridge, The_Eiffel_Tower, lighthouse, windmill, castle, house, barn, church                  | 9   | medium | D   | house/barn/church/castle kept together                                                                     |
| 55  | plc-street    | trivia | On the corner                   | mailbox, fire_hydrant, streetlight, traffic_light, bus, school_bus, bicycle, motorbike                   | 8   | medium | D   | bus/school_bus and bicycle/motorbike kept together                                                         |
| 56  | plc-living    | cosy   | Living room                     | couch, chair, table, bench, bed, dresser, fireplace, picture_frame, pillow, ceiling_fan, fan             | 11  | hard   | D   | furniture group and fan/ceiling_fan kept whole                                                             |
| 57  | plc-cosy      | cosy   | A cosy night in                 | pillow, fireplace, mug, cup, coffee_cup, teapot, book, sleeping_bag                                      | 8   | easy   | DG  | cup/mug/coffee_cup kept together                                                                           |
| 58  | plc-west      | silly  | Wild West                       | horse, hat, rifle, cannon, jail, key, belt, campfire                                                     | 8   | easy   | DG  | rifle/cannon/jail allowed by user                                                                          |
| 59  | spt-ball      | trivia | Game day                        | baseball, basketball, soccer_ball, tennis_racquet, baseball_bat, hockey_stick, golf_club, hockey_puck    | 8   | medium | D   | four long-handle sport tools kept together                                                                 |
| 60  | spt-play      | silly  | Playtime                        | see_saw, swing_set, roller_coaster, skateboard, teddy-bear, snowman, boomerang, dumbbell                 | 8   | medium | DG  |                                                                                                            |
| 61  | shp-shapes    | shapes | Draw a shape                    | circle, octagon, hexagon, square, diamond, sun, stop_sign, triangle                                      | 8   | hard   | D   | unfair by design; sun/stop_sign forced in with the shape group; use rarely                                 |
| 62  | shp-wiggle    | shapes | Wiggle room                     | line, zigzag, squiggle, snake, lightning, river                                                          | 6   | hard   | D   | line/zigzag/squiggle/snake read alike; use rarely                                                          |
| 63  | ani-hop       | silly  | Hoppers, humpers and bumpers    | frog, camel, kangaroo, rabbit, snail, hedgehog, squirrel, monkey                                         | 8   | easy   | DG  |                                                                                                            |
| 64  | nat-backyard  | cosy   | Out the back door               | garden, house_plant, leaf, garden_hose, vase, basket, bucket, rake                                       | 8   | easy   | DG  | garden is a scene, may read as flower/grass (outside set)                                                  |
| 65  | wea-trip      | cosy   | Off on holiday                  | suitcase, backpack, camera, umbrella, binoculars, compass, hat                                           | 7   | medium | DG  |                                                                                                            |

Mix: moods spooky 12, cosy 17, silly 14, trivia 20, shapes 2; difficulty easy 17, medium 29, hard 19. The 12 spooky themes are rows 1 to 12 (spk-*), every one worded from classes that exist (no pumpkin, ghost, witch or coffin class: a ghost drawing will score as whatever the CNN sees, per earlier note, test in spike S1).

Wording rule used: the prompt names a situation or theme, never one answer. Check a few in playtest: 'Funny face' and 'Draw a shape' come close to naming the set.

## 2. 30-day rotation

Rules:

- Daily draw comes from non-spooky themes (the timeless core, S3). 30 days use 30 different themes; no theme repeats inside 30 days, and the same theme returns at the earliest on day 31+ (plenty of spare: 23 non-spooky themes unused in this window).
- Weekly difficulty rhythm (Mon to Sun): easy, medium, medium, hard, easy, medium, easy. Mon is a gentle restart, Thu is the one hard day, Fri and Sun are the fun/cosy days.
- Greedy pick: never the same mood two days running, never the same family prefix (ani, fud, veh...) less than 3 days apart.
- Four themes are held back from the daily core because they are unfair by design: bdy-limbs, shp-shapes, shp-wiggle, veh-jam. Use them as an occasional wildcard (suggest at most once a month, labelled as a challenge) or in private rooms.
- Day 1 is a Monday. Picks are in the table; the order within each difficulty pool is mine and can be reshuffled.

| Day | Wd  | Diff   | Theme id      | Mood   | Prompt                         | Haunted-week override (days 22 to 28)             |
| --- | --- | ------ | ------------- | ------ | ------------------------------ | ------------------------------------------------- |
| 1   | Mon | easy   | ani-barn      | cosy   | Down on the farm               |                                                   |
| 2   | Tue | medium | fud-cheers    | silly  | Raise a glass                  |                                                   |
| 3   | Wed | medium | veh-water     | trivia | On the water                   |                                                   |
| 4   | Thu | hard   | wea-wash      | silly  | Laundry day                    |                                                   |
| 5   | Fri | easy   | ani-cuddly    | cosy   | Something to cuddle            |                                                   |
| 6   | Sat | medium | veh-air       | silly  | Up, up and away                |                                                   |
| 7   | Sun | easy   | fud-sweet     | cosy   | Sweet tooth                    |                                                   |
| 8   | Mon | easy   | ani-safari    | silly  | Safari snapshot                |                                                   |
| 9   | Tue | medium | tls-box       | trivia | Toolbox                        |                                                   |
| 10  | Wed | medium | fud-fruit     | cosy   | Fruit bowl                     |                                                   |
| 11  | Thu | hard   | ani-bird      | trivia | Birds of a feather             |                                                   |
| 12  | Fri | easy   | tls-shed      | cosy   | In the garden shed             |                                                   |
| 13  | Sat | medium | veh-roll      | silly  | Things that roll               |                                                   |
| 14  | Sun | easy   | nat-weather   | trivia | Weather report                 |                                                   |
| 15  | Mon | easy   | ani-pets      | silly  | Furry friends                  |                                                   |
| 16  | Tue | medium | fud-veg       | cosy   | From the veg patch             |                                                   |
| 17  | Wed | medium | mus-loud      | silly  | Turn it up                     |                                                   |
| 18  | Thu | hard   | tec-screen    | trivia | Screen time                    |                                                   |
| 19  | Fri | easy   | fud-fast      | silly  | Lunch run                      |                                                   |
| 20  | Sat | medium | ani-sea       | trivia | Splash! Something from the sea |                                                   |
| 21  | Sun | easy   | nat-wild      | cosy   | Out in the wild                |                                                   |
| 22  | Mon | easy   | tec-time      | trivia | Tick tock                      | spk-storm (easy): Stormy night out there          |
| 23  | Tue | medium | fud-breakfast | cosy   | Breakfast table                | spk-wings (medium): Something that moves at night |
| 24  | Wed | medium | bdy-face      | silly  | Funny face                     | spk-bones (medium): Something bony or squishy     |
| 25  | Thu | hard   | mus-brass     | trivia | Blow your own horn             | spk-crawl (hard): Creepy-crawlies                 |
| 26  | Fri | easy   | plc-cosy      | cosy   | A cosy night in                | spk-witch (easy): What's in the witch's cupboard? |
| 27  | Sat | medium | bdy-doc       | trivia | Check-up                       | spk-place (medium): Somewhere you would not sleep |
| 28  | Sun | easy   | ani-hop       | silly  | Hoppers, humpers and bumpers   | spk-trick (easy): Trick or treat haul             |
| 29  | Mon | easy   | nat-backyard  | cosy   | Out the back door              |                                                   |
| 30  | Tue | medium | bdy-bath      | silly  | In the bathroom                |                                                   |

Haunted slotting (S3):

- Spooky themes live in their own pool and never appear in the normal rotation. A seasonal flag swaps in a whole Mon to Sun week; the last column shows days 22 to 28 as the example (map it onto the real calendar so the week ends on 31 Oct).
- The override keeps the weekday difficulty rhythm: Mon easy, Tue medium, Wed medium, Thu hard, Fri easy, Sat medium, Sun easy (Sun uses spk-trick, easy).
- Replaced base themes are not dropped: slide them to the first free days after the window, or let them return next cycle.
- Spare spooky themes for a longer window (up to 12 days of Haunted): spk-light (hard), spk-myth, spk-dressup, spk-grave, spk-bump (hard). Do not put two hard spooky themes back to back.
- Ghost Rooms in season: let the host pick the spooky pool; spk-storm, spk-witch and spk-trick are the fast ones.

## 3. Daily vs Ghost Room

Game rule that matters (game-design.md, Pillar 2): an accepted answer becomes a tombstone and cannot be reused in that match, and fuses run 8 to 30 s (default 15 s). So a Ghost theme needs many drawable, clearly different classes. Rule used: Ghost-good = easy or a fast medium, 8 or more classes, no unfair confusable group.

| Best for Ghost Room (8+ classes, fast)      | fuse hint |
| ------------------------------------------- | --------- |
| spk-storm (Stormy night out there)          | 8-12 s    |
| spk-witch (What's in the witch's cupboard?) | 8-12 s    |
| spk-trick (Trick or treat haul)             | 8-12 s    |
| ani-barn (Down on the farm)                 | 8-12 s    |
| ani-safari (Safari snapshot)                | 8-12 s    |
| ani-cuddly (Something to cuddle)            | 8-12 s    |
| ani-pets (Furry friends)                    | 8-12 s    |
| fud-sweet (Sweet tooth)                     | 8-12 s    |
| veh-roll (Things that roll)                 | 12-20 s   |
| tls-shed (In the garden shed)               | 8-12 s    |
| nat-wild (Out in the wild)                  | 8-12 s    |
| nat-camp (Camping trip)                     | 12-20 s   |
| mus-loud (Turn it up)                       | 12-20 s   |
| bdy-face (Funny face)                       | 12-20 s   |
| bdy-bath (In the bathroom)                  | 12-20 s   |
| wea-bling (Dress to impress)                | 12-20 s   |
| plc-cosy (A cosy night in)                  | 8-12 s    |
| plc-west (Wild West)                        | 8-12 s    |
| spt-play (Playtime)                         | 12-20 s   |
| ani-hop (Hoppers, humpers and bumpers)      | 8-12 s    |
| nat-backyard (Out the back door)            | 8-12 s    |

Ghost-possible but short (under 8 classes, tombstones run out fast; fine for a 2-player room or as a mixed-in round): fud-fast, veh-air, nat-sky, nat-weather, tec-time, wea-trip.

Daily only (hard, 20 s rewards care, unfair across several turns): spk-wings, spk-crawl, spk-light, spk-place, spk-myth, spk-bones, spk-dressup, spk-grave, spk-bump, ani-sea, ani-bird, fud-fruit, fud-veg, fud-breakfast, fud-appl, fud-cheers, veh-jam, veh-emerg, veh-water, tls-box, tls-sharp, nat-green, nat-water, mus-strings, mus-brass, tec-screen, tec-sticks, tec-desk, bdy-limbs, bdy-doc, bdy-pool, wea-wash, plc-skyline, plc-street, plc-living, spt-ball, shp-shapes, shp-wiggle.

## 4. Defaults applied by this spec

Items 1 to 4 are marked "Default (conductor, changeable)" in `requirements.md` and answers a question the research left open.

1. Wildcard themes (the four unfair ones: bdy-limbs, shp-shapes, shp-wiggle, veh-jam) appear at most once a month, labelled as a challenge. Default (conductor, changeable).
2. Haunted: one week around 31 October (25 to 31 Oct UTC) uses the spooky pool for the daily prompt. The Ghost Room spooky pool (the spooky themes marked DG: spk-storm, spk-witch, spk-trick) stays available all month. Default (conductor, changeable).
3. Rarity is counted per label across all themes, not per theme. Default (conductor, changeable).
4. Theme sets with fewer than 8 classes stay out of rooms with 3 or more players. Default (conductor, changeable).
5. A theme is a category. The rotation picks the day's category; the day's class list is its classes not used in the last 14 days and not retired, and the category needs at least 5 such classes or the next rotation entry is tried (`requirements.md` 2.10 to 2.12; constants in [recognition-and-confirm](../recognition-and-confirm/requirements.md)).

## 5. Unverified

- All difficulty tags and confusable groups (see above).
- Whether the CNN reads 16-colour 320x240 pixel doodles as well as Quick, Draw! bitmaps (likely worse). Spike S1.
- No pumpkin, ghost, witch or coffin class exists. A ghost drawing scores as whatever the CNN sees; per S6 that is a shareable 0. Test in spike S1.
- Same-word clashes: bat (animal) vs baseball_bat, mouse (animal) vs computer mouse, pool (swimming) vs billiards.
- Alcohol (fud-cheers) and weapon or firearm themes (tls-sharp, plc-west) are allowed by the owner. App-store or hackathon age-rating impact is not checked.
- Rotation picks are deterministic greedy output, not tested with players.
