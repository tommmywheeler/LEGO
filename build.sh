#!/bin/sh
# Joins the source files into the single page that gets deployed.
cd "$(dirname "$0")" && cat src/0head.html src/1core.js src/2phys.js src/3bricks.js src/4world.js src/5room.js src/6game.js src/7flight.js src/8main.js > index.html && wc -c index.html
