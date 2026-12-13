# AllStar Zone build

Turns ESPN data into the single-file page served at
https://ibrahim195854-jpg.github.io/allstar-zone/ (`index.html` at the repo root).

## Run

From a clean clone:

    cd build
    node fetch.mjs && node build.mjs

Then publish the produced file as `index.html` at the repo root. GitHub Pages serves it.

## What the two steps do

- `fetch.mjs` refreshes every ESPN file the build reads: teams, rosters with bio (cached 12h),
  scoreboards for the eight ET days covering the Cairo week, standings, all 30 team schedules,
  box scores for finished games in the Cairo window (only the ones not already stored),
  all pages of player season stats, the six leader tables and the two ladders. It then rebuilds
  the per-player records and the per-team stat tables. About 60 HTTP requests, roughly 15 seconds.
  Every call sets a Chrome user agent, because ESPN rejects non-browser agents. A failed call is
  printed with its URL and does not silently pass.
- `build.mjs` renders the page from those files and the templates: `p1.html` (head and CSS),
  `p2.html` (body shell, static dictionary), `p3.html` (the app script), `static.mjs`
  (the pre-rendered no-JavaScript document).

## Paths

Defaults: data in `/tmp`, output `/downloads/nba.html`. Override either:

    NBA_DATA=/path/to/data NBA_OUT=/path/to/index.html node build.mjs

Templates are read from the directory the scripts live in, so the `build/` folder can be run
from anywhere.

## Requirements

Node 18 or newer (global `fetch`). No npm dependencies.

## Notes

- Every displayed time is Cairo time, and games are grouped by Cairo calendar day, not the
  ESPN ET day.
- The page is complete without JavaScript: scores, box scores, standings, team and player
  pages are pre-rendered. Only the box scores for the Cairo window are embedded; every other
  finished game opens its box from ESPN on demand in the app, and the no-JavaScript season
  list links each finished game to ESPN's own game page so no row is a dead end. JavaScript adds live refresh, sheets and filters.
- The pre-rendered date strip is anchored to the build day, so the saved copy opens on the
  build date until it is rebuilt. Rebuild after midnight Cairo (the 45-minute watcher does this
  at the first check after the day changes) for it to open on the current day.
- Deploy is a contents API write of the produced file to `index.html` on `main`; the token is
  the vault item "GitHub token (allstar-zone)".
