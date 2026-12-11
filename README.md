# Sprite Stack RPG

A small action RPG for the browser, drawn with sprite stacking: each character is a pile of flat
slices, so it can turn to face any direction. Built with Phaser, TypeScript and Vite.

This is the first playable level. You are a knight in a walled arena, fighting three waves of
goblins with a sword, a Spin Slash, a dash and a potion. A goblin turns red before it strikes, so
move away or dash. Coins from kills and your settings are saved in the browser.

## Run

You need Node.js 22.12+, 24, or 26+, plus npm and git (one dependency is fetched from GitHub).

```sh
npm ci
npm run dev
```

Open the address that the server prints. To play on a phone or tablet on the same network, run
`npm run dev -- --host` and open the network address on the device.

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

## Controls

| Action     | Keyboard             | Touch                  |
| ---------- | -------------------- | ---------------------- |
| Move       | WASD or arrow keys   | Stick, bottom left     |
| Attack     | J or Space (can hold) | Attack (can hold)      |
| Spin Slash | K                    | Skill                  |
| Dash       | L or Shift           | Dash                   |
| Potion     | 1                    | Potion                 |
| Pause      | Escape               | II button, top centre  |

The game is played in landscape. In portrait it asks you to rotate the device. Rotating, or
leaving the tab, pauses the game until you press Resume or Escape.

The pause menu can restart the level and switch sound, screen shake and flashes. It also sets the
touch buttons to Auto (shown for touch input, hidden once you use the keyboard), Always or Never.

## How it is put together

| Path          | Contents                                                                       |
| ------------- | ------------------------------------------------------------------------------ |
| `src/main.ts` | Wires input, sound, save and HUD to the Phaser game                            |
| `src/game/`   | Game rules with no Phaser or DOM: combat, enemy behaviour, pathing, pause      |
| `src/scenes/` | Loading, and the level scene that draws the rules and runs physics             |
| `src/stack/`  | Turns slice images into pre-rotated sprite frames                              |
| `src/fx/`     | Pixel effects                                                                  |
| `src/input/`  | Keyboard and touch, merged into one input state                                |
| `src/ui/`     | HTML status bar and menus over the canvas                                      |
| `src/audio/`  | Sound effects synthesised with Web Audio                                       |
| `src/save/`   | Versioned save in `localStorage`                                               |
| `src/config/` | Balance numbers (checked on load) and presentation tuning                      |
| `src/data/`   | Level layouts and waves                                                        |
| `public/art/` | Slice images and the floor tile                                                |
| `test/`       | Unit tests                                                                     |

The page also exposes `window.__omGame` (`getState()` and `runSelfTests()`) for automated smoke
tests.

## Credits

- [Phaser](https://github.com/phaserjs/phaser), MIT License
- [eventemitter3](https://github.com/primus/eventemitter3), included in Phaser, MIT License
- [pixelfx](https://github.com/patch-gg/pixelfx), MIT License, used for the pixel effects

The full license texts and notices, including those for code bundled in Phaser's build, are in
[`public/THIRD_PARTY_LICENSES.txt`](public/THIRD_PARTY_LICENSES.txt). The build copies the file to
`dist/`.
