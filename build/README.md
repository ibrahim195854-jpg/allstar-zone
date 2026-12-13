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
- The pre-rendered date strip is anchored to the day the snapshot was captured on, read from the
  data itself and falling back to the nearest day that has games when the capture day has none,
  so a rebuild on any day opens on that day's slate. A saved copy still describes the day it was
  built, so the page is rebuilt and published twice a day: shortly after Cairo midnight, and
  again once the last game of the night has finished.
- The in-page live refresh runs every 30 seconds while a game is on (scores, the box score inside
  an open game, and the stats/standings panels). It shares one scoreboard response per cycle,
  makes no requests while the tab is hidden, runs one cycle at a time, and backs off to 60s, 120s,
  240s and then 300s when ESPN answers with an error, 403 or 429, dropping straight back to 30s
  when a cycle succeeds or the tab comes back into view.
- Deploy is a contents API write of the produced file to `index.html` on `main`; the token is
  the vault item "GitHub token (allstar-zone)".
