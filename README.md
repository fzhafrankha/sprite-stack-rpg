# Sprite Stack RPG

A small action RPG for the browser, drawn with sprite stacking: each character is a pile of flat
slices, so it can turn to face any direction. Built with Phaser, TypeScript and Vite.

## The story

A knight is on holiday with his wife and their two daughters when monsters attack. The girls are
killed and his wife is taken. He swears to save her and to cut down everything that stands in his
way. The violence is never shown: the opening scene cuts to dark and comes back to two ribbons on
the ground.

He fights through the Cursed Forest, one level after another. Near the end of each level the
monsters carry his wife off again, and a short scene shows it. The Goblin King guards the last
forest level. When he falls, the Monster Lord takes her up into the Frozen Peaks, where the Frost
Giant holds the last pass. When the Giant falls, the Lord hauls her cage out into the Scorched
Desert, where the Sand Tyrant guards the way. When the Tyrant falls, the Lord takes her down into the
Sunken Crypt, where the Bone Lich rules the dead. Beyond it stands the castle, where the Monster Lord
waits for a duel, one on one. At the end the two are together again, and they remember their daughters.

## Biomes and their hazards

| Biome           | Levels | Boss         | Weather   | Hazards                                        |
| --------------- | ------ | ------------ | --------- | ---------------------------------------------- |
| Cursed Forest   | 15     | Goblin King  | Spores    | Cursed pools poison                            |
| Frozen Peaks    | 20     | Frost Giant  | Snow      | Cold, ice patches, ice shards that slow        |
| Scorched Desert | 20     | Sand Tyrant  | Sandstorm | Heat, quicksand, gusts, stings and sand bolts  |
| Sunken Crypt    | 20     | Bone Lich    | Mist      | Darkness, grasping hands, poison puddles       |
| Castle          | 1      | Monster Lord | Embers    | Brazier fire burns                             |

- Poison and burn hurt over a few seconds. Slow lowers your speed.
- In the peaks the cold builds up while you are away from a fire. Once it is full it slows and hurts
  you, until you stand in the ring of a campfire.
- On ice you keep sliding.
- In the desert the heat builds up in the same way. An oasis or a patch of shade cools you.
- Quicksand slows you and pulls you down the longer you stay. Once you are under it hurts. Dash to
  get out.
- A sandstorm blows in gusts. Each one is announced by a sound and a sign, then pushes you sideways.
  Monsters are not pushed, and the wind never carries you into quicksand.
- Scorpion stings poison, and the sand bolts of the dust mages slow.
- In the crypt the dark closes in while you are away from a lantern. It only narrows your view: it
  never hurts or slows you, and warnings of attacks stay visible through it.
- Grasping hands show a mark on the ground, then reach up and hold you where you stand for a moment.
  Dash to break free.
- The slam of a bloated corpse leaves a puddle that poisons while you stand in it.
- Every ground hazard is marked on the ground, and each effect on you is listed under your health
  with a symbol, its name and a bar. Apart from the sandstorm's gusts, weather is only for looks.

## How to play

- Pick a level on the map. Each cleared level opens the next one. The map has one page per biome;
  turn the page with its buttons or the left and right arrow keys.
- A level is a winding route through its biome. An arrow at the screen edge points to the next goal.
  Side trails lead to chests.
- When you step into an arena its gates close, and monsters arrive in waves. Beat every wave and
  the gates open again.
- Reach the shrine at the end of the route (the cage in the castle) to clear the level. Kills and chests pay coins.
- Spend coins in the shop (see [The shop](#the-shop)).
- A monster turns red before it strikes, so move away or dash. Bosses show a warning before every attack.
- Your progress, coins, purchases and settings are saved in the browser.

## The shop

The shop has one tab for each kind of goods. Each entry says what it does, what it costs and, when
you cannot buy or use it yet, why. Some goods unlock after you clear a given level. Everything you
buy is saved.

| Tab         | Goods                                                                                  |
| ----------- | -------------------------------------------------------------------------------------- |
| Items       | Potion, Antidote, Hot Drink, Bomb and Strength Tonic. Buy one, or fill up to the limit |
| Swords      | Iron, Thorn, Kingsbane, Venom, Ember and Frost, each with its own effect. Upgradable    |
| Armor       | Three tiers of armor, plus Herbal Mail (poison), Ashen Plate (burn and heat) and Fur Mantle (cold) |
| Accessories | Swift Boots, Coin Ring, Ice Cleats, Warm Charm and Life Amulet                         |
| Heroes      | Knight, Frost Warden, Flame Dancer, Paladin and Storm Caller, each with its own skill and upgrades |

Iron pushes monsters farther, Thorn strikes twice on every third hit, Kingsbane deals more damage
to bosses, Venom poisons, Ember burns and Frost slows.

You use one kind of item at a time: put it in the item slot in the shop, then press Item in a level.
You wear one armor and one accessory at a time. A resistance armor is worn in place of the
tiered armor, and you can switch back whenever you like.

## Run

You need Node.js 22.12+, 24, or 26+, plus npm and git (one dependency is fetched from GitHub).

```sh
npm ci
npm run dev
```

Open the address that the server prints. To play on a phone or tablet on the same network, run
`npm run dev -- --host` and open the network address on the device.

## Test mode

For trying the game out on a phone or tablet, add `?test` to the address, for example
`http://192.168.1.10:4173/?test`. It works in the built game too.

A **Test** button appears at the top, beside the pause button (on a keyboard, press `` ` ``). Its
panel pauses the game and can:

- go to any level, or play any scene;
- add 10000 coins, or unlock every level and own every good, fully upgraded;
- switch god mode (nothing takes health) and restore health;
- clear the current arena, or win the level;
- show a frame counter: frames per second, frame time, and the slowest frame of the last 5 seconds;
- reset the test save.

Test mode keeps its own save, so your real progress is never read or changed. Without `?test`
there is no button and nothing differs.

## Test and build

| Command             | What it does                      |
| ------------------- | --------------------------------- |
| `npm test`          | Run the unit tests                |
| `npm run typecheck` | Type-check without emitting files |
| `npm run build`     | Type-check, then build to `dist/` |

To build and then serve the built game, also to other devices on your network:

```sh
npm run build && npx vite preview --host
```

## Deploy to Cloudflare Workers

The game is a static site, so Workers can serve `dist/` as static assets with no server code.
You need a Cloudflare account; the free plan is enough.

1. Create `wrangler.jsonc` in the project root:

   ```jsonc
   {
     "name": "sprite-stack-rpg",
     "compatibility_date": "2026-12-01",
     "assets": { "directory": "./dist" }
   }
   ```

   The name becomes part of the address:
   `https://sprite-stack-rpg.<your-subdomain>.workers.dev`.

2. Sign in once, then build and deploy:

   ```sh
   npx wrangler@4 login
   npm run build
   npx wrangler@4 deploy --dry-run   # optional check, uploads nothing
   npx wrangler@4 deploy
   ```

   The last command prints the public address. To publish an update, build and deploy again.

### Deploy on every push

1. Commit `wrangler.jsonc` and push the repository to GitHub.
2. In the Cloudflare dashboard, open Workers & Pages and import the repository.
3. Use `npm run build` as the build command and `npx wrangler deploy` as the deploy command.
4. Keep the Worker name in the dashboard the same as `name` in `wrangler.jsonc`.

The build image ships a Node.js version that this project supports. To pin another one, set the
`NODE_VERSION` build variable.

Static asset requests are free. The free plan allows 20,000 files of up to 25 MiB each, far above
the size of this build.

## Controls

| Action     | Keyboard             | Touch                  |
| ---------- | -------------------- | ---------------------- |
| Move       | WASD or arrow keys   | Stick, bottom left     |
| Attack     | J or Space (can hold) | Attack (can hold)      |
| Skill      | K                    | Skill                  |
| Dash       | L or Shift           | Dash                   |
| Potion     | 1                    | Potion                 |
| Item       | 2                    | Item                   |
| Pause      | Escape               | II button, top centre  |

The game is played in landscape. In portrait it asks you to rotate the device. Rotating, or
leaving the tab, pauses the game until you press Resume or Escape.

The pause menu can resume, restart the level, open the settings or return to the map.

Settings (from the title, the map or the pause menu) cover sound effects, music, screen shake,
flashes, reduced motion, text size (100%, 125% or 150%) and an assist mode that makes hits weaker.
The touch buttons can be Auto (shown for touch input, hidden once you use the keyboard), Always or
Never.

## The flow of the game

```
Title -> (new game: opening scene) -> Map -> Level -> scene -> Results -> next Level or Map
                                                \-> You fell -> Retry, Shop or Map
Forest 15 (Goblin King) -> scene: to the peaks -> Results -> Peaks 1 ... Peaks 20 (Frost Giant)
Peaks 20 -> scene: to the desert -> Results -> Desert 1 ... Desert 20 (Sand Tyrant)
Desert 20 -> scene: to the crypt -> Results -> Crypt 1 ... Crypt 20 (Bone Lich)
Crypt 20 -> scene: to the castle -> Results -> Castle (Monster Lord) -> ending scene -> credits -> Title
```

- A scene plays the first time a level is cleared; replays go straight to the results. The ending plays on the first clear of the castle.
- Scenes can be skipped with the Skip button or Escape, Enter or Space.
- The shop opens from the map, the results and the death screen.
- Each part of the game has its own music: title and map, the forest, the peaks, the desert, the
  crypt, the boss fights, the castle and the ending.

## How it is put together

| Path          | Contents                                                                              |
| ------------- | ------------------------------------------------------------------------------------- |
| `src/main.ts` | Wires input, sound, save and HUD to the Phaser game                                   |
| `src/flow/`   | The screens of the game and how one leads to the next (`next`), and the router        |
| `src/game/`   | Game rules with no Phaser or DOM: combat, bosses, level run, shop, loadout, pathing   |
| `src/scenes/` | Loading, the level scene, the menu backdrop and the cutscene player                   |
| `src/render/` | Level layers, unit drawing, the objective arrow and the camera                        |
| `src/stack/`  | Turns slice images into pre-rotated sprite frames, and the model registry             |
| `src/art/`    | Registries of every picture, model and map node, with its size                        |
| `src/fx/`     | Pixel effects                                                                         |
| `src/input/`  | Keyboard and touch, merged into one input state                                       |
| `src/ui/`     | HTML status bar, pause menu and screens (title, map, shop, settings, results)         |
| `src/audio/`  | Sound effects and the music sequencer, both synthesised with Web Audio                |
| `src/save/`   | Versioned save in `localStorage`                                                      |
| `src/config/` | Balance numbers (checked on load) and presentation tuning                             |
| `src/data/`   | The 76 level maps, the list of biomes and the cutscenes, as data                      |
| `public/art/` | Slice images, backdrops and the map pages                                             |
| `test/`       | Unit tests                                                                            |

Levels are text maps, one character per 16 px tile, parsed and checked by the code in `src/game/`.
A cutscene is a list of actors with timed positions and a list of captions. A song is a list of
voices, each a string of notes, and the sequencer repeats it. All of it is plain data, so a level,
a scene or a tune can be changed without touching the rules.

### Adding a biome

The order of the game is the `BIOMES` list in `src/data/levels/index.ts`. Levels, map pages, unlock
order, weather, hazards and music all follow from it.

1. Write the level files in `src/data/levels/`.
2. Add the new id to `BiomeId` in `src/types/level.ts`.
3. Add an entry to `BIOMES` before the castle: name, levels, music track, intro scene, objective,
   ambient effect, weather, allowed hazard zones, kidnap scenes and level-check rules. Keeping the castle last
   means old saves stay valid.
4. Add its pictures to `public/art/` and register them in `BIOME_ART` and `MAP_PAGES`
   (`src/art/environment.ts`), one map node per level.
5. For its own music or scenes, add the id to `TrackId` or `CutsceneId` in `src/types/flow.ts`, then
   the song to `src/audio/tracks.ts` or the scene to `src/data/cutscenes.ts`.

The page also exposes `window.__omGame` (`getState()` and `runSelfTests()`) for automated smoke
tests.

## Credits

- [Phaser](https://github.com/phaserjs/phaser), MIT License
- [eventemitter3](https://github.com/primus/eventemitter3), included in Phaser, MIT License
- [pixelfx](https://github.com/patch-gg/pixelfx), MIT License, used for the pixel effects

The pictures, the music and the sound effects were made for this game. The music and the sound
effects are synthesised in the browser, so they bring no third-party files.

The full license texts and notices, including those for code bundled in Phaser's build, are in
[`public/THIRD_PARTY_LICENSES.txt`](public/THIRD_PARTY_LICENSES.txt). The build copies the file to
`dist/`.
