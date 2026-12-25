# Rocket Box

A 3D game about building brick rockets on a workshop bench and flying them as high as they will go. Physics is realistic, and each height mark (100 m, 250 m, 500 m, 1 km and on to orbit and the moon) opens new parts.

Play: https://tommmywheeler.github.io/LEGO/

Every push to `main` deploys the site through GitHub Pages.

## How it is put together

`index.html` is the whole game and is built from `src/`. Edit the source files, then run `./build.sh`.

| File | What is in it |
| --- | --- |
| `0head.html` | Page, styles and layout |
| `1core.js` | Worlds, parts list, height marks |
| `2phys.js` | Flight physics, building rules, orbits, height estimate |
| `3bricks.js` | Brick shapes, part models, printed markings, loose bricks |
| `4world.js` | Ground, sky, clouds, smoke, launch site |
| `5room.js` | The workshop |
| `6game.js` | Saves, sound, building screen |
| `7flight.js` | Flying, map, flight report |
| `8main.js` | Start-up, controls, main loop |

The workshop and trees are modelled and lit in Blender (`pip install bpy`) by the scripts in `bake/`; the results are in `shop/`, which must sit beside `index.html`. Because the page fetches those files, run it from a web server (`python3 -m http.server`), not by opening the file. The bake scripts use the paths of the machine they were written on, so change those first.

## Building a rocket

A rocket is a list of slots: nose, pod, chute and extra at the top, then a body, engine, wings, boosters and legs for each stage (up to four). Every slot holds one part and choosing another replaces it. `parse`, `compose` and `fit` in `2phys.js` do this, and `rate` works out the five bars.

## Tests

`npm i three@0.170.0`, then from `test/`:

- `node rules.mjs` makes thousands of random part swaps and checks every rocket stays legal with one part per slot.
- `node chk.mjs` checks that every part's bricks touch.
- `node career.mjs` looks for rockets that reach each height mark with the parts opened before it.
- `node fly.mjs` flies a set of rockets with the full physics.
- `node corr.mjs` flies random rockets and compares the result with the stability bar.
