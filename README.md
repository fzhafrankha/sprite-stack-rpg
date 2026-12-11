# Sprite Stack RPG

A small action RPG for the browser, drawn with sprite stacking: each character is a pile of flat
slices, so it can turn to face any direction. Built with Phaser, TypeScript and Vite.

This is the first playable level. You are a knight in a walled arena, fighting three waves of
goblins with a sword, a Spin Slash, a dash and a potion. A goblin turns red before it strikes, so
move away or dash. Coins from kills and your settings are saved in the browser.

## Run

You need Node.js 22.12 or newer in the 22 line, 24, or 26 and later, plus npm and git (one
dependency is fetched from GitHub).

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
| `npx vite preview`  | Serve the built `dist/`           |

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

### pixelfx notices

Reproduced from the `NOTICE.md` of pixelfx. Its paths refer to the pixelfx repository; this game
does not include its gallery or fonts.

> **Hugo Duprez.** `src/core/sim.js` and the effects that say so at the top of their file adapt Sprite Fusion's
> open-source pixel art VFX (https://www.spritefusion.com/pixel-art-vfx), Copyright (c) 2026 Hugo Duprez, MIT License.
>
> **Hollow Crown.** `src/core/act.js` adapts how Hollow Crown plays its skills (poses on 12 fps steps, hit-stops, the springy
> straw target), from
> https://github.com/rehan-remade/hollow-crown, Copyright (c) 2026 rehan-remade, MIT License.
>
> **Patch Pixel.** The font in `gallery/fonts` is Patch's own and is not covered by this repository's MIT license. See
> `gallery/fonts/NOTICE.md`.

### Third-party license

The components above are each distributed under the MIT License, with these copyright notices:

- Phaser: Copyright (c) 2026 Richard Davey, Phaser Studio Inc.
- eventemitter3: Copyright (c) 2014 Arnout Kazemier
- pixelfx: Copyright (c) 2026 Patch; Copyright (c) 2026 Hugo Duprez
- Hollow Crown, adapted in pixelfx: Copyright (c) 2026 rehan-remade

```text
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
