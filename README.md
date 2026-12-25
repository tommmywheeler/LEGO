# Rocket Box

A 3D game about building brick rockets on a workshop bench, testing them, and flying them with realistic physics, from the first hop to a moon landing.

Play: https://tommmywheeler.github.io/LEGO/

Every push to `main` deploys the site through GitHub Pages.

## How it is put together

`index.html` is the whole game and is built from `src/`. Edit the source files, then run `./build.sh`.

| File | What is in it |
| --- | --- |
| `0head.html` | Page, styles and layout |
| `1core.js` | Worlds, parts list, goals, upgrades |
| `2phys.js` | Flight physics, building rules, orbits, height estimate |
| `3bricks.js` | Brick shapes, part models, printed markings, loose bricks |
| `4world.js` | Ground, sky, clouds, smoke, launch site |
| `5room.js` | The workshop |
| `6game.js` | Saves, sound, building screen |
| `7flight.js` | Flying, map, flight report |
| `8main.js` | Start-up, controls, main loop |

## Tests

`npm i three@0.170.0`, then from `test/`: `node rules.mjs` makes thousands of random edits and checks every rocket stays legal. `node chk.mjs` checks that every part's bricks touch.
