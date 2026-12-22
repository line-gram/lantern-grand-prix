# Lantern Grand Prix

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/line-gram/lantern-grand-prix/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/line-gram/lantern-grand-prix/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

An original dusk-festival kart racer in the browser, built for
make.fun's best kart racer game bounty.

Eight karts line up under the paper lanterns and race **three laps**
of the Lantern Circuit — a plum-hill climb, a lakeside S-bend, the
festival hairpin and a fast downhill run home. You start at the back
of the grid and charge through seven named rivals (Momo, Pippa,
Bruno, Suki, Otto, Wren and Gus), each with their own pace and lane
manners.

- **Item boxes** glow on the racing line. The draw depends on your
  position: leaders get a Bubble Guard or a Slick Jar to drop behind,
  the tail of the pack gets Ember Rockets and the untouchable
  Lantern Surge.
- **Drift** the corners with Shift and release for a mini-boost;
  teal **boost pads** wait on corner exits; coins arc through the
  bends for the tidy drivers; the grass is slow and bumpy.
- Live **standings tower**, **minimap** with every kart on it, lap
  counter, race clock, best lap, speedometer and a confetti finish
  with full results.

## Play

Serve `game/` with any static server, or run `node serve.ts` and open
http://localhost:8080. No build step, no network requests, no assets —
every pixel is canvas code and every sound is synthesized WebAudio
(engine putter, marimba loop, rocket whoosh, fanfare).

- **↑ / W** accelerate, **↓ / S** brake, **← → / A D** steer
- **Shift** drift (release charged for a mini-boost)
- **Space** use item, **P** pause, **M** mute, **R** restart
- Mouse/touch: hold a side of the canvas to steer, double-tap for item

Screenshot presets for the dossier live at
`?shot=grid|pack|boost|finish`; each one puts the real game into a
real mid-race state.

## Layout

- `game/src/config.js` — tuning, palette, rival roster, item catalogue
- `game/src/track.js` — the Lantern Circuit: segments, decoration, pickups, minimap
- `game/src/karts.js` — rival drivers: lanes, cornering, rubber-banding, spins
- `game/src/items.js` — position-weighted item draw and effects
- `game/src/world.js` — race phases, player physics, laps, standings
- `game/src/render.js` — dusk sky, pseudo-3D road, karts, HUD, cards
- `game/src/audio.js` — synthesized engine, chimes and festival loop
- `game/src/input.js` — keyboard plus pointer driving zones
- `game/src/shots.js` — screenshot presets
- `main.ts` — hand-in program: copies `game/` + `screenshots/` out and
  writes `dossier.json` via `vendor/makefun-game.ts`

MIT licensed. Original idea, art, sounds and names.
