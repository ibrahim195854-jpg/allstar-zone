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

## Accounts

The page carries a small accounts layer: email and password sign up and sign in, a display
name, and the teams a reader follows. A logged-out visitor keeps every view; accounts only add
the personal layer on top.

- Backend: Supabase. The project URL and the publishable key sit in one place, the
  `ACCT_URL` / `ACCT_KEY` pair near the top of the accounts block in `p3.html`. The
  publishable key is public by design and is what every browser client ships; a secret key
  (`service_role` / `sb_secret_...`) must never be added to the templates or the built page.
- Schema: `supabase/profiles.sql` at the repo root, run once in the Supabase SQL editor. It
  creates `public.profiles`, row level security for the owner's own row, and the trigger that
  creates a profile on sign up.
- Requests go straight to the Supabase REST endpoints with `fetch`; there is no SDK and no
  npm dependency. Every request has a 9 second ceiling, and a blocked or offline request
  reports itself in the sheet instead of hanging.
- The follow list is still `localStorage` (`az-follow`), so the star, the Following panel and
  the team sheet behave exactly as before. When a reader is signed in, the list is merged with
  the profile on sign in and pushed back on every change.
- Notifications and history are part of the same profile screen, not new pages. Both are
  derived from the scores the page already holds: a "final" item for a followed team's game
  that finished in the last 24 hours, and a "starts soon" item within 45 minutes of tipoff,
  deduplicated by game id and capped at 25 in `localStorage` (`az-notify`). History is the
  followed teams' last twelve finished games from the season table already in the snapshot.
  Nothing is stored on the server for either, so the schema does not change.
- Browser alerts are opt-in: the profile asks for the notification permission, and an alert
  fires from the open page or a background tab. No push service, no service worker, no backend.
