# Prompt themes for the Daily Dig

This file holds the fixed theme catalogue (section 1), the daily rotation (section 2), the tier rule (section 3) and the offline pipeline that produces the tiers (section 4). A daily run uses 7 themes (decisions S49) chosen by the rotation of S61. The shipped data module is committed in `packages/shared/contract` (decisions S39, S50) and is generated from the pipeline output; the tests in `tasks.md` check it against this file. The game never recomputes a tier at runtime.

Quick, Draw! data CC BY 4.0. Class labels come from the DoodleNet `class_names.txt` (345 raw labels). Of these, 17 are excluded (section 0), so 328 are usable, and every usable class sits in at least one theme. Credit line in the app footer and the submission: "Quick, Draw! data CC BY 4.0" (Google Creative Lab, https://github.com/googlecreativelab/quickdraw-dataset).

How to read this file: difficulty tags, confusable groups and the room flags are judgement from shape similarity, unverified against data (no public per-class accuracy exists). Spike S1 (200 team doodles) is the point to re-tag any theme where top-1 fails more than half the time. Every theme was machine-checked: all labels exist in the 345, none is on the exclude list, 5 to 12 classes, no duplicates. A theme that holds two or more members of a confusable group holds the whole group, except where its note says otherwise.

## 0. Exclude list (17)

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

The 17 are still CNN outputs. If the CNN answers one of them, the label is off-theme and scores 0 (S6), because no theme lists it.

## 1. Themes (120)

Columns: `pool` is the rotation pool of section 2 (`main`, `spooky` or `wildcard`). `Use` D = daily only, DG = daily and also good for a Ghost Room turn (section 5). Difficulty is for a 30-second sketch. `n` = class count.

| #   | id            | pool     | mood   | Prompt shown to player          | Classes (raw labels)                                                                                     | n   | Diff   | Use | Note                                                                                                       |
| --- | ------------- | -------- | ------ | ------------------------------- | -------------------------------------------------------------------------------------------------------- | --- | ------ | --- | ---------------------------------------------------------------------------------------------------------- |
| 1   | spk-storm     | spooky   | spooky | Stormy night out there          | moon, star, lightning, cloud, tornado, rain, mountain, tree                                              | 8   | easy   | DG  | cloud/tornado/rain kept together                                                                           |
| 2   | spk-witch     | spooky   | spooky | What's in the witch's cupboard? | broom, mushroom, cat, owl, hat, hourglass, key, teapot, spider                                           | 9   | easy   | DG  |                                                                                                            |
| 3   | spk-wings     | spooky   | spooky | Something that moves at night   | bat, owl, flying_saucer, butterfly, dragon, angel, snake, mosquito, bee, ant, spider                     | 11  | medium | D   | bee/ant/mosquito/spider group forced in; bat may be drawn as baseball bat (scores 0)                       |
| 4   | spk-crawl     | spooky   | spooky | Creepy-crawlies                 | spider, ant, bee, mosquito, scorpion, crab, lobster, snail, snake                                        | 9   | hard   | D   | two confusable groups (bugs; crab/lobster/scorpion)                                                        |
| 5   | spk-light     | spooky   | spooky | A light in the dark             | candle, lantern, flashlight, light_bulb, floor_lamp, chandelier, campfire, moon                          | 8   | hard   | D   | five light sources look alike; whole group in set                                                          |
| 6   | spk-place     | spooky   | spooky | Somewhere you would not sleep   | house, barn, church, castle, lighthouse, door, stairs, fence                                             | 8   | medium | D   | house/barn/church/castle group kept whole                                                                  |
| 7   | spk-myth      | spooky   | spooky | Not of this world               | dragon, angel, mermaid, flying_saucer, broom, crown, sword, hourglass                                    | 8   | medium | D   | sword group (saw/knife/axe/hammer) is outside the set, so sword may be read as one of them; accept as miss |
| 8   | spk-bones     | spooky   | spooky | Something bony or squishy       | skull, brain, tooth, eye, ear, bandage, syringe, stethoscope                                             | 8   | medium | D   | eye alone from the face group, so no face-part clash                                                       |
| 9   | spk-dressup   | spooky   | spooky | Costume party                   | crown, hat, bowtie, eyeglasses, moustache, beard, goatee, helmet                                         | 8   | medium | D   | beard/goatee/moustache kept together; the three are a coin flip for the CNN                                |
| 10  | spk-grave     | spooky   | spooky | Midnight in the yard            | shovel, rake, ladder, stairs, fence, door, bucket                                                        | 7   | medium | D   | ladder/stairs both in                                                                                      |
| 11  | spk-bump      | spooky   | spooky | Things that go bump             | door, bed, chair, couch, bench, table, dresser, fireplace                                                | 8   | hard   | D   | five-piece furniture group kept whole                                                                      |
| 12  | spk-trick     | spooky   | spooky | Trick or treat haul             | lollipop, cookie, donut, ice_cream, popsicle, cake, birthday_cake, peanut                                | 8   | easy   | DG  | cake/birthday_cake kept together                                                                           |
| 13  | ani-barn      | main     | cosy   | Down on the farm                | cow, pig, sheep, horse, duck, rabbit, barn, tractor                                                      | 8   | easy   | DG  |                                                                                                            |
| 14  | ani-safari    | main     | silly  | Safari snapshot                 | lion, tiger, cat, elephant, giraffe, zebra, monkey, rhinoceros, crocodile                                | 9   | easy   | DG  | lion/tiger/cat kept together                                                                               |
| 15  | ani-sea       | main     | trivia | Splash! Something from the sea  | shark, dolphin, whale, fish, octopus, sea_turtle, snorkel                                                | 7   | medium | D   | shark/dolphin/whale/fish group; in 30 s they read alike                                                    |
| 16  | ani-bird      | main     | trivia | Birds of a feather              | bird, parrot, owl, flamingo, swan, duck, penguin, feather, butterfly                                     | 9   | hard   | D   | seven bird classes; whole group in set                                                                     |
| 17  | ani-cuddly    | main     | cosy   | Something to cuddle             | bear, panda, teddy-bear, pillow, sheep, kangaroo, hedgehog, pig                                          | 8   | easy   | DG  | bear/panda kept together                                                                                   |
| 18  | ani-pets      | main     | silly  | Furry friends                   | dog, cat, lion, tiger, mouse, rabbit, squirrel, raccoon                                                  | 8   | easy   | DG  | mouse is the animal, not the computer mouse                                                                |
| 19  | fud-fruit     | main     | cosy   | Fruit bowl                      | apple, pear, onion, banana, pineapple, strawberry, watermelon, grapes, blueberry, blackberry, peas       | 11  | medium | D   | pear/apple/onion and berry/grape/pea clusters both kept whole                                              |
| 20  | fud-veg       | main     | cosy   | From the veg patch              | carrot, broccoli, asparagus, string_bean, potato, onion, mushroom, peanut                                | 8   | medium | D   | broccoli/asparagus/string_bean kept together                                                               |
| 21  | fud-fast      | main     | silly  | Lunch run                       | pizza, sandwich, hamburger, hot_dog, bread, steak, cookie                                                | 7   | easy   | DG  | four fast foods kept together                                                                              |
| 22  | fud-sweet     | main     | cosy   | Sweet tooth                     | cake, birthday_cake, cookie, donut, ice_cream, lollipop, popsicle, strawberry                            | 8   | easy   | DG  | cake/birthday_cake kept together                                                                           |
| 23  | fud-breakfast | main     | cosy   | Breakfast table                 | bread, toaster, coffee_cup, cup, mug, teapot, spoon, fork, frying_pan                                    | 9   | medium | D   | cup/mug/coffee_cup identical shape; whole group in set                                                     |
| 24  | fud-appl      | main     | trivia | Kitchen giants                  | stove, oven, microwave, dishwasher, washing_machine, toaster, sink                                       | 7   | hard   | D   | five appliance boxes kept together; sink also sits in the bath group (alone, so fine)                      |
| 25  | fud-cheers    | main     | silly  | Raise a glass                   | wine_bottle, wine_glass, bottlecap, cup, mug, coffee_cup, teapot                                         | 7   | medium | D   | alcohol items; check store/age rating                                                                      |
| 26  | veh-jam       | wildcard | trivia | Rush hour                       | car, bus, school_bus, truck, pickup_truck, van, firetruck, ambulance, police_car                         | 9   | hard   | D   | nine boxy vehicles; the unfairest set, daily only                                                          |
| 27  | veh-emerg     | main     | trivia | Sirens!                         | firetruck, ambulance, police_car, truck, pickup_truck, van, car, fire_hydrant, helicopter, traffic_light | 10  | hard   | D   | seven-vehicle group forced in                                                                              |
| 28  | veh-air       | main     | silly  | Up, up and away                 | airplane, helicopter, flying_saucer, hot_air_balloon, parachute, rainbow, cloud                          | 7   | medium | DG  | airplane/helicopter/flying_saucer kept together                                                            |
| 29  | veh-water     | main     | trivia | On the water                    | sailboat, speedboat, canoe, cruise_ship, aircraft_carrier, submarine, ocean, lighthouse                  | 8   | medium | D   | three-boat group kept whole; ship hulls look alike                                                         |
| 30  | veh-roll      | main     | silly  | Things that roll                | bicycle, motorbike, skateboard, rollerskates, tractor, train, bulldozer, roller_coaster                  | 8   | medium | DG  | bicycle/motorbike kept together                                                                            |
| 31  | tls-box       | main     | trivia | Toolbox                         | drill, pliers, scissors, screwdriver, nail, paint_can, paintbrush, shovel, rake, anvil                   | 10  | medium | D   | pliers/scissors kept together; paintbrush alone from the thin-stick group                                  |
| 32  | tls-sharp     | main     | trivia | Handle with care                | knife, saw, sword, axe, hammer, screwdriver, nail, anvil, drill                                          | 9   | hard   | D   | five handled tools kept together; weapon theme, mark 'allowed' by user                                     |
| 33  | tls-shed      | main     | cosy   | In the garden shed              | shovel, rake, garden_hose, bucket, basket, vase, umbrella, paint_can                                     | 8   | easy   | DG  |                                                                                                            |
| 34  | nat-green     | main     | cosy   | Something green                 | tree, palm_tree, bush, grass, cactus, house_plant, leaf, mushroom                                        | 8   | hard   | D   | five green-cluster group kept whole                                                                        |
| 35  | nat-sky       | main     | cosy   | Sparkle in the sky              | sun, star, snowflake, flower, moon, rainbow, lightning                                                   | 7   | medium | DG  | sun/star/snowflake/flower kept together; sun may read as circle                                            |
| 36  | nat-weather   | main     | trivia | Weather report                  | umbrella, rain, cloud, tornado, rainbow, lightning, snowman                                              | 7   | easy   | DG  | cloud/tornado/rain kept together                                                                           |
| 37  | nat-wild      | main     | cosy   | Out in the wild                 | mountain, campfire, leaf, feather, rainbow, mushroom, snail, squirrel                                    | 8   | easy   | DG  |                                                                                                            |
| 38  | nat-water     | main     | trivia | By the water                    | beach, ocean, river, pond, lighthouse, snorkel, diving_board, waterslide                                 | 8   | hard   | D   | four water scenes look alike; whole group in set                                                           |
| 39  | nat-camp      | main     | cosy   | Camping trip                    | tent, campfire, backpack, sleeping_bag, flashlight, compass, binoculars, mountain                        | 8   | medium | DG  |                                                                                                            |
| 40  | mus-strings   | main     | trivia | Strings and keys                | violin, cello, guitar, harp, piano                                                                       | 5   | hard   | D   | violin/cello/guitar kept together                                                                          |
| 41  | mus-brass     | main     | trivia | Blow your own horn              | trumpet, trombone, clarinet, saxophone, megaphone, microphone, headphones                                | 7   | hard   | D   | four tube instruments kept together                                                                        |
| 42  | mus-loud      | main     | silly  | Turn it up                      | radio, stereo, headphones, microphone, megaphone, drums, guitar, violin, cello                           | 9   | medium | DG  | radio/stereo and violin/cello/guitar kept together                                                         |
| 43  | tec-screen    | main     | trivia | Screen time                     | television, computer, laptop, cell_phone, telephone, remote_control, camera, keyboard                    | 8   | hard   | D   | six screen/rectangle classes kept together                                                                 |
| 44  | tec-time      | main     | trivia | Tick tock                       | clock, alarm_clock, wristwatch, hourglass, bracelet                                                      | 5   | easy   | DG  | clock/alarm_clock/wristwatch kept together; only five classes                                              |
| 45  | tec-sticks    | main     | trivia | Small and stick-like            | pencil, crayon, marker, paintbrush, matches, lighter, eraser, paper_clip, book, envelope                 | 10  | hard   | D   | six thin sticks kept whole; fire items allowed by user                                                     |
| 46  | tec-desk      | main     | cosy   | Desk drawer                     | envelope, book, paper_clip, eraser, calculator, scissors, pliers, key                                    | 8   | medium | D   | scissors/pliers and envelope/book kept together                                                            |
| 47  | bdy-face      | main     | silly  | Funny face                      | smiley_face, eye, mouth, nose, ear, moustache, beard, goatee, eyeglasses, tooth                          | 10  | medium | DG  | smiley_face/eye/mouth/nose and facial hair groups kept whole                                               |
| 48  | bdy-limbs     | wildcard | trivia | Head to toe                     | hand, finger, foot, toe, arm, leg, elbow, knee                                                           | 8   | hard   | D   | eight overlapping body parts kept whole; consider drop from daily                                          |
| 49  | bdy-doc       | main     | trivia | Check-up                        | stethoscope, syringe, bandage, toothbrush, toothpaste, tooth, eyeglasses, brain                          | 8   | medium | D   |                                                                                                            |
| 50  | bdy-bath      | main     | silly  | In the bathroom                 | toilet, bathtub, hot_tub, pool, sink, toothbrush, toothpaste, lipstick                                   | 8   | medium | DG  | bathtub/hot_tub/pool/sink kept together                                                                    |
| 51  | bdy-pool      | main     | silly  | Pool party                      | pool, hot_tub, bathtub, sink, diving_board, waterslide, snorkel                                          | 7   | medium | D   | water container group kept whole                                                                           |
| 52  | wea-wash      | main     | silly  | Laundry day                     | t-shirt, sweater, jacket, pants, shorts, sock, shoe, flip_flops, underwear, belt                         | 10  | hard   | D   | two clothing groups kept whole                                                                             |
| 53  | wea-bling     | main     | cosy   | Dress to impress                | crown, necklace, bracelet, bowtie, lipstick, eyeglasses, purse, hat, belt                                | 9   | medium | DG  |                                                                                                            |
| 54  | plc-skyline   | main     | trivia | Around the world                | skyscraper, bridge, The_Eiffel_Tower, lighthouse, windmill, castle, house, barn, church                  | 9   | medium | D   | house/barn/church/castle kept together                                                                     |
| 55  | plc-street    | main     | trivia | On the corner                   | mailbox, fire_hydrant, streetlight, traffic_light, bus, school_bus, bicycle, motorbike                   | 8   | medium | D   | bus/school_bus and bicycle/motorbike kept together                                                         |
| 56  | plc-living    | main     | cosy   | Living room                     | couch, chair, table, bench, bed, dresser, fireplace, picture_frame, pillow, ceiling_fan, fan             | 11  | hard   | D   | furniture group and fan/ceiling_fan kept whole                                                             |
| 57  | plc-cosy      | main     | cosy   | A cosy night in                 | pillow, fireplace, mug, cup, coffee_cup, teapot, book, sleeping_bag                                      | 8   | easy   | DG  | cup/mug/coffee_cup kept together                                                                           |
| 58  | plc-west      | main     | silly  | Wild West                       | horse, hat, rifle, cannon, jail, key, belt, campfire                                                     | 8   | easy   | DG  | rifle/cannon/jail allowed by user                                                                          |
| 59  | spt-ball      | main     | trivia | Game day                        | baseball, basketball, soccer_ball, tennis_racquet, baseball_bat, hockey_stick, golf_club, hockey_puck    | 8   | medium | D   | four long-handle sport tools kept together                                                                 |
| 60  | spt-play      | main     | silly  | Playtime                        | see_saw, swing_set, roller_coaster, skateboard, teddy-bear, snowman, boomerang, dumbbell                 | 8   | medium | DG  |                                                                                                            |
| 61  | shp-shapes    | wildcard | shapes | Draw a shape                    | circle, octagon, hexagon, square, diamond, sun, stop_sign, triangle                                      | 8   | hard   | D   | unfair by design; sun/stop_sign forced in with the shape group; use rarely                                 |
| 62  | shp-wiggle    | wildcard | shapes | Wiggle room                     | line, zigzag, squiggle, snake, lightning, river                                                          | 6   | hard   | D   | line/zigzag/squiggle/snake read alike; use rarely                                                          |
| 63  | ani-hop       | main     | silly  | Hoppers, humpers and bumpers    | frog, camel, kangaroo, rabbit, snail, hedgehog, squirrel, monkey                                         | 8   | easy   | DG  |                                                                                                            |
| 64  | nat-backyard  | main     | cosy   | Out the back door               | garden, house_plant, leaf, garden_hose, vase, basket, bucket, rake                                       | 8   | easy   | DG  | garden is a scene, may read as flower/grass (outside set)                                                  |
| 65  | wea-trip      | main     | cosy   | Off on holiday                  | suitcase, backpack, camera, umbrella, binoculars, compass, hat                                           | 7   | medium | DG  |                                                                                                            |
| 66  | spk-lab       | spooky   | spooky | The mad scientist's lab         | brain, light_bulb, skull, syringe, lightning, hourglass, candle, eye                                     | 8   | medium | D   | skull/brain/eye also sit in spk-bones                                                                      |
| 67  | spk-ship      | spooky   | spooky | Ghost ship ahoy                 | sailboat, skull, sword, cannon, key, parrot, octopus, moon                                               | 8   | medium | DG  | bat is not in this set, so a bat drawing scores 0                                                          |
| 68  | spk-cellar    | spooky   | spooky | Down in the cellar              | bat, spider, mouse, candle, stairs, bucket, broom, lantern                                               | 8   | medium | D   | mouse is the animal                                                                                        |
| 69  | spk-snack     | spooky   | spooky | The monster's midnight snack    | steak, hot_dog, mushroom, frying_pan, teapot, fork, knife, spoon                                         | 8   | easy   | DG  | fork/knife/spoon thin group kept whole                                                                     |
| 70  | ani-jungle    | main     | silly  | Deep in the jungle              | monkey, parrot, snake, crocodile, tiger, frog, palm_tree, banana                                         | 8   | easy   | DG  |                                                                                                            |
| 71  | ani-ice       | main     | cosy   | Brr, it's icy out               | penguin, whale, snowflake, snowman, mountain, fish, sweater, bear                                        | 8   | easy   | DG  | whale/fish kept together                                                                                   |
| 72  | ani-pond      | main     | cosy   | At the pond                     | frog, duck, swan, fish, snail, pond, mosquito, leaf                                                      | 8   | easy   | DG  |                                                                                                            |
| 73  | ani-tiny      | main     | trivia | Tiny critters                   | ant, bee, mosquito, butterfly, snail, spider, mouse, hedgehog                                            | 8   | medium | D   | bee/ant/mosquito/spider group kept whole                                                                   |
| 74  | ani-big       | main     | silly  | Really big animals              | elephant, whale, giraffe, rhinoceros, camel, bear, horse, cow                                            | 8   | easy   | DG  |                                                                                                            |
| 75  | ani-zoo       | main     | silly  | A day at the zoo                | zebra, panda, kangaroo, lion, flamingo, penguin, camel, giraffe, monkey                                  | 9   | easy   | DG  | lion is alone from the big-cat group; tiger and cat are outside                                            |
| 76  | ani-desert    | main     | trivia | Desert crossing                 | camel, cactus, snake, scorpion, sun, mountain, skull                                                     | 7   | medium | D   |                                                                                                            |
| 77  | ani-reef      | main     | cosy   | Under the sea                   | octopus, crab, lobster, sea_turtle, fish, shark, submarine, snorkel                                      | 8   | medium | DG  | shark/fish kept together; crab/lobster kept together                                                       |
| 78  | ani-noisy     | main     | silly  | Noisy neighbours                | dog, cat, parrot, mosquito, drums, alarm_clock, megaphone, police_car                                    | 8   | medium | D   | mosquito and police_car are the jokes                                                                      |
| 79  | fud-picnic    | main     | cosy   | Picnic blanket                  | sandwich, apple, watermelon, grapes, basket, cookie, banana, strawberry                                  | 8   | easy   | DG  |                                                                                                            |
| 80  | fud-party     | main     | silly  | Party table                     | pizza, birthday_cake, hot_dog, sandwich, cup, cookie, bowtie, lollipop                                   | 8   | easy   | DG  |                                                                                                            |
| 81  | fud-cook      | main     | trivia | The chef's tools                | frying_pan, knife, fork, spoon, teapot, oven, stove, microwave, toaster                                  | 9   | medium | D   | fork/knife/spoon kept whole; four appliance boxes kept together                                            |
| 82  | fud-grow      | main     | cosy   | Grow your own                   | carrot, potato, onion, peas, string_bean, strawberry, watermelon, rake, shovel                           | 9   | medium | D   | string_bean/peas kept together                                                                             |
| 83  | fud-market    | main     | cosy   | Farmers' market                 | apple, pear, pineapple, banana, blueberry, blackberry, grapes, basket                                    | 8   | medium | D   | berry/grape group kept whole                                                                               |
| 84  | fud-bbq       | main     | silly  | Barbecue in the garden          | steak, hot_dog, hamburger, fork, campfire, bread, onion, sun                                             | 8   | easy   | DG  |                                                                                                            |
| 85  | veh-race      | main     | silly  | Ready, set, go!                 | car, motorbike, bicycle, skateboard, rollerskates, speedboat, horse, airplane                            | 8   | medium | DG  |                                                                                                            |
| 86  | veh-work      | main     | trivia | Big machines at work            | bulldozer, tractor, truck, pickup_truck, firetruck, train, drill, helicopter                             | 8   | medium | D   | truck/pickup_truck/firetruck kept together                                                                 |
| 87  | veh-sky       | main     | cosy   | Look up!                        | airplane, helicopter, parachute, hot_air_balloon, bird, bat, cloud, sun                                  | 8   | easy   | DG  |                                                                                                            |
| 88  | veh-sea       | main     | trivia | Ships and subs                  | submarine, aircraft_carrier, cruise_ship, canoe, sailboat, speedboat, lighthouse                         | 7   | hard   | D   | three-boat group and ship hulls kept whole                                                                 |
| 89  | veh-town      | main     | trivia | Getting around town             | bus, school_bus, train, bicycle, car, van, traffic_light, stop_sign                                      | 8   | medium | D   | bus/school_bus/car/van kept together                                                                       |
| 90  | veh-fire      | main     | trivia | Fire station                    | firetruck, fire_hydrant, ladder, helmet, axe, matches, house                                             | 7   | medium | D   |                                                                                                            |
| 91  | tls-diy       | main     | trivia | Weekend DIY                     | hammer, saw, screwdriver, drill, nail, ladder, paint_can, paintbrush, pliers                             | 9   | hard   | D   | five handled tools kept together                                                                           |
| 92  | tls-art       | main     | cosy   | Art class                       | paintbrush, crayon, pencil, marker, eraser, scissors, picture_frame, paint_can                           | 8   | medium | D   | pencil/crayon/marker/paintbrush thin group kept whole                                                      |
| 93  | tls-clean     | main     | silly  | Clean-up time                   | broom, bucket, sink, toothbrush, washing_machine, dishwasher, garden_hose                                | 7   | medium | D   |                                                                                                            |
| 94  | nat-night     | main     | cosy   | Starry night                    | moon, star, owl, bat, campfire, tent, lantern, flashlight                                                | 8   | easy   | DG  |                                                                                                            |
| 95  | nat-seasons   | main     | cosy   | Four seasons                    | snowman, snowflake, sun, flower, leaf, umbrella, rain, tree                                              | 8   | easy   | DG  |                                                                                                            |
| 96  | nat-island    | main     | silly  | Desert island                   | palm_tree, beach, ocean, crab, sun, sailboat, shark, parrot                                              | 8   | easy   | DG  | shark alone from the fish group                                                                            |
| 97  | nat-peaks     | main     | trivia | High peaks                      | mountain, river, bridge, cloud, snowflake, helicopter, bear, tree                                        | 8   | medium | D   |                                                                                                            |
| 98  | nat-flower    | main     | cosy   | Flower shop                     | flower, vase, house_plant, cactus, leaf, garden, basket, bee                                             | 8   | medium | D   |                                                                                                            |
| 99  | nat-shore     | main     | trivia | Waves and shores                | ocean, beach, lighthouse, crab, sailboat, whale, dolphin                                                 | 7   | medium | D   |                                                                                                            |
| 100 | nat-party     | main     | cosy   | Garden party                    | bench, flower, bee, butterfly, teapot, cake, hat, umbrella                                               | 8   | easy   | DG  |                                                                                                            |
| 101 | mus-band      | main     | silly  | Start a band                    | drums, guitar, piano, saxophone, trumpet, microphone, headphones, stereo                                 | 8   | medium | DG  |                                                                                                            |
| 102 | mus-orch      | main     | trivia | Orchestra pit                   | violin, cello, harp, piano, trumpet, trombone, clarinet, drums                                           | 8   | hard   | D   | violin/cello and the brass tubes kept together                                                             |
| 103 | tec-gadget    | main     | trivia | Gadget drawer                   | cell_phone, remote_control, camera, headphones, calculator, flashlight, light_bulb, keyboard             | 8   | hard   | D   | rectangle gadgets look alike; whole group in set                                                           |
| 104 | tec-office    | main     | trivia | At the office                   | computer, laptop, keyboard, telephone, envelope, paper_clip, calculator, chair, table                    | 9   | hard   | D   | computer/laptop/keyboard kept together                                                                     |
| 105 | tec-attic     | main     | silly  | Grandma's attic                 | radio, telephone, television, camera, clock, lantern, rollerskates, teddy-bear                           | 8   | medium | DG  |                                                                                                            |
| 106 | tec-school    | main     | cosy   | Back to school                  | backpack, pencil, eraser, book, school_bus, crayon, scissors, clock                                      | 8   | easy   | DG  |                                                                                                            |
| 107 | bdy-gym       | main     | silly  | Hit the gym                     | dumbbell, shoe, sock, shorts, t-shirt, headphones, bicycle, basketball                                   | 8   | medium | D   |                                                                                                            |
| 108 | bdy-morning   | main     | cosy   | Morning routine                 | toothbrush, toothpaste, mug, alarm_clock, sock, shoe, bread, toaster                                     | 8   | medium | D   |                                                                                                            |
| 109 | bdy-hands     | main     | trivia | Give us a hand                  | hand, finger, bracelet, wristwatch, nail, scissors                                                       | 6   | hard   | D   | nail may be read as a fingernail; accept as a pun                                                          |
| 110 | wea-winter    | main     | cosy   | Bundle up                       | sweater, jacket, sock, hat, snowman, snowflake, pants, shoe                                              | 8   | easy   | DG  |                                                                                                            |
| 111 | wea-beach     | main     | silly  | Beach bag                       | flip_flops, shorts, t-shirt, eyeglasses, umbrella, sun, beach, popsicle                                  | 8   | easy   | DG  |                                                                                                            |
| 112 | wea-lost      | main     | silly  | Lost and found                  | key, umbrella, sock, wristwatch, eyeglasses, purse, cell_phone, book                                     | 8   | medium | D   |                                                                                                            |
| 113 | plc-main      | main     | cosy   | Main street                     | house, church, skyscraper, streetlight, mailbox, bench, fire_hydrant, traffic_light                      | 8   | medium | D   |                                                                                                            |
| 114 | plc-tale      | main     | trivia | Once upon a time                | castle, crown, dragon, sword, horse, key, door, mermaid                                                  | 8   | medium | DG  | dragon, crown and sword also sit in spk-myth                                                               |
| 115 | plc-fair      | main     | silly  | At the funfair                  | roller_coaster, see_saw, swing_set, hot_air_balloon, ice_cream, teddy-bear, lollipop, waterslide         | 8   | easy   | DG  |                                                                                                            |
| 116 | plc-bed       | main     | cosy   | Lights out                      | bed, pillow, teddy-bear, alarm_clock, moon, book, floor_lamp, sleeping_bag                               | 8   | easy   | DG  |                                                                                                            |
| 117 | plc-sofa      | main     | cosy   | Time to relax                   | couch, pillow, television, remote_control, hot_tub, book, headphones, teddy-bear                         | 8   | medium | D   |                                                                                                            |
| 118 | spt-toys      | main     | silly  | Toy box                         | teddy-bear, boomerang, skateboard, drums, crayon, train, soccer_ball, castle                             | 8   | easy   | DG  |                                                                                                            |
| 119 | shp-round     | main     | shapes | Something round                 | circle, cookie, clock, soccer_ball, donut, moon, pizza, basketball, baseball, sun                        | 10  | hard   | D   | ten round shapes read alike; unfair by design but in the main pool                                         |
| 120 | shp-pointy    | main     | shapes | Something pointy                | triangle, star, pencil, knife, cactus, sword, mountain, crown                                            | 8   | medium | D   | triangle alone from the shape group                                                                        |

Mix: pools main 100, spooky 16, wildcard 4. Moods cosy 35, trivia 35, silly 30, spooky 16, shapes 4. Difficulty easy 37, medium 57, hard 26.

Every spooky theme is worded from classes that exist. There is no pumpkin, ghost, witch or coffin class, so a ghost drawing scores as whatever the CNN sees (section 7).

Wording rule: the prompt names a situation or theme, never one answer. Check a few in playtest: "Funny face", "Draw a shape" and "Something round" come close to naming the set.

## 2. Daily rotation

A date gets 7 distinct themes, one per round. The rotation is a pure function of the date (S43, S61). It reads no database and no clock, and the app, the server and the tests share one implementation.

### Pools and day layout

- `main`: every theme whose pool is `main` (100). Most rounds come from here.
- `spooky`: the 16 spk-* themes. They appear only in the spooky week.
- `wildcard`: bdy-limbs, shp-shapes, shp-wiggle and veh-jam, unfair by design. They appear only on challenge days.

Each date has a fixed layout of slots:

| Date (UTC)                                                                       | Slots                                                   | `challenge` |
| -------------------------------------------------------------------------------- | ------------------------------------------------------- | ----------- |
| 25 to 31 October (the spooky week, S3)                                           | Rounds 6 and 7 from `spooky`, rounds 1 to 5 from `main` | false       |
| The third Thursday of a month (day 15 to 21, weekday 4), outside the spooky week | Round 7 from `wildcard`, rounds 1 to 6 from `main`      | true        |
| Any other date                                                                   | Rounds 1 to 7 from `main`                               | false       |

Spooky and wildcard themes fit S61 because each pool runs its own no-repeat cycle: within the dates that use a pool, no theme of that pool repeats until every theme of the pool has been used. The spooky week uses 14 spooky slots a year, so no spooky theme repeats within one week.

### Cycles

- Each pool is consumed as an endless stream of cycles. A cycle is the whole pool in a shuffled order. Cycle `c` of pool `p` uses the order from a seeded shuffle with seed `"<p>:<c>:<salt>"`, where `salt` starts at 0.
- The dates from `SCHEDULE_EPOCH` (2026-01-01) onward take themes from the streams in date order. A date takes its special slots first (spooky or wildcard), then its `main` slots.
- To fill a slot, the date takes the first theme of the current cycle's remaining list that keeps the day valid (below). A theme that does not fit stays in the list for a later date. The result names, for every slot, its theme, its pool and its cycle number.
- When the remaining list is empty, the next cycle starts. A date may hold the last themes of one cycle and the first of the next. No theme appears twice in one date.
- If a slot cannot be filled while the cycle still has remaining themes, the whole cycle is rebuilt from its first slot with the next `salt`. The pipeline check (section 4) fails when a cycle needs more than `ROTATION_MAX_SALT` (20) tries from 2026 to 2040. With the catalogue above, no cycle needs more than 2.
- A date before `SCHEDULE_EPOCH` is outside the rotation and raises an error.

### A valid day

- The 7 themes are distinct.
- Any two themes of the day share at most 2 classes (`DAY_MAX_SHARED_CLASSES`, S61).
- At most 3 themes of the day are hard (`DAY_MAX_HARD`).
- No theme of the day appeared on any of the previous `ROTATION_MIN_GAP_DAYS` (7) dates, so a theme at the end of one cycle never returns the next day at the start of the next.

### Admin override

- An admin can set the 7 themes of any date through admin-console. The override is stored in that date's `daily_prompts` row and wins over the rotation.
- An override names 7 known, distinct theme ids from any pool and passes the distinct, shared-class and hard-theme rules of a valid day. The gap rule does not apply. Its `challenge` flag is true when it holds a wildcard theme.
- An override is refused once any player has a stored round for that date, so a played day never changes.
- An override changes only its own date. The rotation of every other date stays the same, so an override theme may also appear on a nearby date.

### Other rules

- Round order inside a date is slot order: the `main` themes in the order they were taken, then the special slots at their rounds.
- Ghost Rooms use the same catalogue as a pool (section 5) and import the same module, so rooms never read a database for prompts.
- A catalogue change (a new theme, a dropped class) changes the rotation of every date that has no `daily_prompts` row yet. Stored rows never change (daily-dig Requirement 1.4).

## 3. Tier rule

Every class has a rank inside its theme: rank 1 is the class most people would draw first, rank `n` the least likely. A tier follows from the rank and the class count `n` of the theme (at least 5, so `m = n - 1` is at least 4). With `r = rank - 1`:

| Condition (integers only)    | Tier | Name      | Metres |
| ---------------------------- | ---- | --------- | ------ |
| `5 * r < m`                  | 1    | Crumb     | 4      |
| `m <= 5 * r < 2 * m`         | 2    | Pebble    | 8      |
| `2 * m <= 5 * r < 3 * m`     | 3    | Nugget    | 15     |
| `3 * m <= 5 * r < 4 * m`     | 4    | Crystal   | 28     |
| `4 * m <= 5 * r` and `r < m` | 5    | Relic     | 45     |
| `r = m`                      | 6    | Moonstone | 70     |

Worked examples (an illustration of the rule, not pipeline output):

| Theme size | Tiers from rank 1 to rank n                                                                    |
| ---------- | ---------------------------------------------------------------------------------------------- |
| 5 classes  | Crumb, Pebble, Nugget, Crystal, Moonstone                                                      |
| 8 classes  | Crumb, Crumb, Pebble, Nugget, Nugget, Crystal, Relic, Moonstone                                |
| 12 classes | Crumb, Crumb, Crumb, Pebble, Pebble, Nugget, Nugget, Crystal, Crystal, Relic, Relic, Moonstone |

Properties the data tests check: rank 1 is always Crumb, rank `n` is always Moonstone, and tier never falls as rank rises. A class may sit at a different rank, and so a different tier, in another theme. Room bonuses use the same tier (`TIER_ROOM_BONUS`: Crumb 0, Pebble 40, Nugget 80, Crystal 120, Relic 160, Moonstone 200).

## 4. Offline tier pipeline

The pipeline runs once, offline, by the team. It is not part of the app, the Worker or the tests, and its output is committed. Scripts live under `scripts/prompt-tiers/`. Re-running it is a pull request that changes the data module.

| Stage | Name                | Input                                                    | Output                                                                                        |
| ----- | ------------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| a     | Frequency prior     | The `wordfreq` word list and each class label as a word  | A commonness score per class. Used to break ties and to seed the language-model prompt        |
| b     | Language-model pass | One prompt per theme listing its classes                 | A ranking per theme of "what most people would draw first for this theme"                     |
| c     | Team review         | The ranking per theme                                    | The final ranking. The team may swap neighbours; nothing else changes                         |
| d     | Recognition filter  | The QuickDraw `recognized` flag of each class's drawings | Classes whose recognised share is below `CLASS_MIN_RECOGNISED_RATE` (default 0.8) are dropped |
| e     | Tier assignment     | The final ranking after the filter                       | Tiers by the rule in section 3, each theme's pool, and the committed module                   |
| f     | Rotation check      | The committed module                                     | The rotation of section 2 run from `SCHEDULE_EPOCH` to 2040-12-31, with its report            |

Rules:

- The final rank of a class is its language-model rank, with ties broken by the frequency prior (higher commonness first) and then by the review.
- Stage d runs before the tiers are assigned, so the ranks used in section 3 count only the classes that stay.
- A theme left with fewer than 5 classes is reviewed by hand. If it cannot be repaired it leaves the module.
- The recognised share is measured on a fixed sample of each class's drawings from the QuickDraw dataset, with the sample size as a named constant in the pipeline.
- The output records its inputs: the model name, the date, the sample size and the `wordfreq` version, in a comment at the top of the module.
- The pipeline prints a report: classes dropped with their rate, themes under 5 classes, the size of each pool, and the largest `salt` any cycle needed.
- The build fails when the `main` pool has fewer than 70 themes, the `spooky` pool fewer than 14, the `wildcard` pool none, or any cycle needs more than `ROTATION_MAX_SALT` tries (requirements O3).

## 5. Daily vs Ghost Room

Game rule that matters (`game-design.md`, Pillar 2): an accepted answer becomes a tombstone and cannot be reused in that match, and fuses run 8 to 30 s (default 15 s). So a Ghost theme needs many drawable, clearly different classes. Rule used: Ghost-good means easy or a fast medium, 8 or more classes, and no unfair confusable group.

Best for Ghost Rooms (8 or more classes, fast): spk-storm, spk-witch, spk-trick, ani-barn, ani-safari, ani-cuddly, ani-pets, fud-sweet, veh-roll, tls-shed, nat-wild, nat-camp, mus-loud, bdy-face, bdy-bath, wea-bling, plc-cosy, plc-west, spt-play, ani-hop, nat-backyard, spk-ship, spk-snack, ani-jungle, ani-ice, ani-pond, ani-big, ani-zoo, ani-reef, fud-picnic, fud-party, fud-bbq, veh-race, veh-sky, nat-night, nat-seasons, nat-island, nat-party, mus-band, tec-attic, tec-school, wea-winter, wea-beach, plc-tale, plc-fair, plc-bed, spt-toys.

Ghost-possible but short (under 8 classes, tombstones run out fast; fine for a 2-player room or as a mixed-in round): fud-fast, veh-air, nat-sky, nat-weather, tec-time, wea-trip.

Daily only (hard, or unfair across several turns): spk-wings, spk-crawl, spk-light, spk-place, spk-myth, spk-bones, spk-dressup, spk-grave, spk-bump, ani-sea, ani-bird, fud-fruit, fud-veg, fud-breakfast, fud-appl, fud-cheers, veh-jam, veh-emerg, veh-water, tls-box, tls-sharp, nat-green, nat-water, mus-strings, mus-brass, tec-screen, tec-sticks, tec-desk, bdy-limbs, bdy-doc, bdy-pool, wea-wash, plc-skyline, plc-street, plc-living, spt-ball, shp-shapes, shp-wiggle, spk-lab, spk-cellar, ani-tiny, ani-desert, ani-noisy, fud-cook, fud-grow, fud-market, veh-work, veh-sea, veh-town, veh-fire, tls-diy, tls-art, tls-clean, nat-peaks, nat-flower, nat-shore, mus-orch, tec-gadget, tec-office, bdy-gym, bdy-morning, bdy-hands, wea-lost, plc-main, plc-sofa, shp-round, shp-pointy.

## 6. Defaults applied by this spec

1. Wildcard themes (bdy-limbs, shp-shapes, shp-wiggle, veh-jam) appear only as round 7 on the third Thursday of a month, and that day is labelled a challenge.
2. The spooky week is 25 to 31 October (UTC). Rounds 6 and 7 of those dates are spooky themes. The Ghost Room spooky themes marked DG stay available to rooms all year.
3. Rarity is a fixed tier per class and theme (section 3), not a count across themes or days. A class can be Crumb in one theme and Relic in another.
4. Theme sets with fewer than 8 classes stay out of rooms with 3 or more players.
5. A day holds at most 3 hard themes. Moods are not balanced within a day.

## 7. Unverified

- All difficulty tags and confusable groups (see above).
- How well the CNN reads canvas doodles through the vector input (recognition-and-confirm Requirement 2). Spike S1.
- No pumpkin, ghost, witch or coffin class exists. A ghost drawing scores as whatever the CNN sees; per S6 that is a shareable 0. Test in spike S1.
- Same-word clashes: bat (animal) vs baseball_bat, mouse (animal) vs computer mouse, pool (swimming) vs billiards, nail (tool) vs fingernail.
- Alcohol (fud-cheers) and weapon or firearm themes (tls-sharp, plc-west) are allowed by the owner. App-store or hackathon age-rating impact is not checked.
- The tiers of section 3 are built by the pipeline and are not tested with players. The first playtest may swap neighbours in the review stage.
- The recognition filter at 0.8 may drop more classes than expected. The pipeline report says so before anything is committed.
