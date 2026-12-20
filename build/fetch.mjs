/* Refreshes every ESPN data file the build reads, then build.mjs renders from them.
   Run: node fetch.mjs && node build.mjs   (both need a normal browser user-agent for ESPN) */
import fs from 'fs';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const T = (process.env.NBA_DATA || '/tmp').replace(/\/?$/, '/');
const BASE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';
const CORE = 'https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba';
const WEBV2 = 'https://site.web.api.espn.com/apis/v2/sports/basketball/nba';
const SEASON = 2027, SEASONTYPE = 2;
const ET_OFFSETS = [-4, -3, -2, -1, 0, 1, 2, 3];
const CAIRO_OFFSETS = [-3, -2, -1, 0, 1, 2, 3];

const sleep = ms => new Promise(r => setTimeout(r, ms));
const rd = (p, d) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return d; } };
const wr = (p, o) => fs.writeFileSync(p, JSON.stringify(o));
const dayKey = (d, tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d).replace(/-/g, '');
const etKey = d => dayKey(d, 'America/New_York');
const cairoKey = d => dayKey(d, 'Africa/Cairo');
const r1 = v => (v == null || v === '' || isNaN(Number(v))) ? null : Math.round(Number(v) * 10) / 10;

let calls = 0, fails = [];
async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'application/json' } });
      calls++;
      if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + url);
      return await r.json();
    } catch (e) {
      if (i === tries - 1) { fails.push(url + ' :: ' + e.message); return null; }
      await sleep(600 * (i + 1));
    }
  }
}

/* ---------- normalizers ---------- */
const LOGO = ab => `https://a.espncdn.com/i/teamlogos/nba/500/${String(ab).toLowerCase()}.png`;

function linesOf(c) {
  return ((c.linescores || []).map(x => (x.displayValue != null ? x.displayValue : String(x.value))));
}
function boardGame(ev) {
  const c = (ev.competitions || [])[0] || {};
  const ty = ((c.status || {}).type) || {};
  const o = { id: ev.id, date: ev.date, state: ty.state || 'pre', detail: (c.status || {}).detail || '', day: etKey(new Date(ev.date)) };
  (c.competitors || []).forEach(x => {
    const side = x.homeAway === 'home' ? 'home' : 'away';
    o[side] = {
      ab: x.team.abbreviation,
      score: x.score == null ? null : (x.score.displayValue != null ? x.score.displayValue : String(x.score.value != null ? x.score.value : x.score)),
      lines: linesOf(x)
    };
  });
  return o;
}
const TS_KEYS = ['fieldGoalsMade-fieldGoalsAttempted', 'fieldGoalPct', 'threePointFieldGoalsMade-threePointFieldGoalsAttempted',
  'threePointFieldGoalPct', 'freeThrowsMade-freeThrowsAttempted', 'freeThrowPct', 'totalRebounds', 'assists', 'steals', 'blocks', 'turnovers'];
const PL_MAP = { MIN: 'min', PTS: 'pts', FG: 'fg', '3PT': 'tp', FT: 'ft', REB: 'reb', AST: 'ast', TO: 'to', STL: 'stl', BLK: 'blk', '+/-': 'pm' };

function boxFrom(sum, id) {
  const comp = ((sum.header || {}).competitions || [])[0] || {};
  const st = comp.status || {}, ty = st.type || {};
  const out = { id: String(id), date: comp.date || null, state: ty.state || 'pre', detail: st.detail || '', day: etKey(new Date(comp.date)), home: null, away: null, ts: {}, top: {}, pl: {} };
  (comp.competitors || []).forEach(x => {
    const side = x.homeAway === 'home' ? 'home' : 'away';
    out[side] = { ab: x.team.abbreviation, score: x.score == null ? null : (x.score.displayValue != null ? x.score.displayValue : String(x.score.value != null ? x.score.value : x.score)), lines: linesOf(x) };
  });
  if (!out.home || !out.away) return null;
  const bs = sum.boxscore || {};
  (bs.teams || []).forEach(t => {
    const side = t.homeAway === 'home' ? 'home' : 'away';
    const o = {};
    (t.statistics || []).forEach(s => { if (TS_KEYS.includes(s.name)) o[s.name] = s.displayValue; });
    out.ts[side] = o;
  });
  (bs.players || []).forEach(t => {
    /* ESPN's boxscore.players entries carry no homeAway, so the side comes from the
       team abbreviation; both teams used to fall into "away" and one wiped the other */
    const ab = (t.team || {}).abbreviation;
    const side = ab && out.home && ab === out.home.ab ? 'home'
      : (ab && out.away && ab === out.away.ab ? 'away' : null);
    if (!side) return;
    const st0 = (t.statistics || [])[0];
    if (!st0) return;
    const names = st0.names || [];
    const rows = [];
    (st0.athletes || []).forEach(a => {
      if (a.didNotPlay || !a.athlete) return;
      /* the per-player values live in a.stats; a.statistics is empty */
      const vals = a.stats || [];
      const r = { n: a.athlete.displayName, s: a.starter ? 1 : 0 };
      names.forEach((nm, i) => { const k = PL_MAP[nm]; if (k) r[k] = vals[i]; });
      if (r.min === '0:00' || r.min === '0') return;
      rows.push(r);
    });
    out.pl[side] = rows;
    out.top[side] = rows.slice()
      .sort((a, b) => Number(b.pts || 0) - Number(a.pts || 0))
      .slice(0, 3)
      .map(r => ({ n: r.n, pts: Number(r.pts || 0), reb: r.reb, ast: r.ast, min: r.min }));
  });
  return out;
}

function flatAthlete(a, names) {
  const o = {};
  (a.categories || []).forEach(cat => {
    const nm = (names[cat.name] || []);
    (cat.values || []).forEach((v, i) => { if (nm[i]) o[nm[i]] = v; });
  });
  return o;
}

/* ---------- main ---------- */
const today = new Date();
const etDays = ET_OFFSETS.map(off => { const d = new Date(today); d.setUTCDate(d.getUTCDate() + off); return etKey(d); });
const cairoDays = CAIRO_OFFSETS.map(off => { const d = new Date(today); d.setUTCDate(d.getUTCDate() + off); return cairoKey(d); });

console.log('refresh', new Date().toISOString(), 'ET days', etDays[0] + '..' + etDays[etDays.length - 1]);

/* 1. teams */
const teamsJson = await get(`${BASE}/teams`);
if (teamsJson) wr(T + 'nba_teams.json', teamsJson);
const teamList = ((teamsJson || rd(T + 'nba_teams.json', {})).sports[0].leagues[0].teams || []).map(t => t.team);
console.log('teams', teamList.length);

/* 2. rosters (with bio) - refreshed when older than 12h */
let rostersBio = rd(T + 'rosters_bio.json', {});
const rosterAge = Date.now() - (fs.existsSync(T + 'rosters_bio.json') ? fs.statSync(T + 'rosters_bio.json').mtimeMs : 0);
if (Object.keys(rostersBio).length < 30 || rosterAge > 12 * 3600 * 1000) {
  const fresh = {};
  for (const t of teamList) {
    const j = await get(`${BASE}/teams/${t.id}?enable=roster`);
    if (!j || !j.team) { fails.push('roster ' + t.abbreviation); continue; }
    fresh[t.abbreviation] = {
      id: String(t.id), name: t.displayName,
      players: (j.team.athletes || []).map(a => ({
        id: String(a.id), n: a.fullName || a.displayName, j: a.jersey || '',
        p: (a.position || {}).abbreviation || '', h: a.displayHeight || '', w: a.displayWeight || '',
        age: a.age || null, exp: (a.experience || {}).years == null ? '' : String((a.experience || {}).years),
        col: (a.college || {}).name || ''
      }))
    };
    await sleep(120);
  }
  if (Object.keys(fresh).length >= 28) {
    rostersBio = fresh;
    wr(T + 'rosters_bio.json', fresh);
    const slim = {};
    Object.entries(fresh).forEach(([ab, t]) => {
      slim[ab] = { id: t.id, name: t.name, players: t.players.map(p => ({ n: p.n, j: p.j, p: p.p, id: p.id })) };
    });
    wr(T + 'rosters.json', slim);
  }
}
console.log('rosters', Object.keys(rostersBio).length, 'players', Object.values(rostersBio).reduce((n, x) => n + (x.players || []).length, 0));

/* 2b. injury status for every player, from the roster endpoint of the same site API this
   build already reads. Kept for 30 minutes; a player is only marked when ESPN states a
   status, and an entry with no status is dropped rather than guessed. */
const injFile = T + 'injuries.json';
let injuries = rd(injFile, {});
const injAge = Date.now() - (fs.existsSync(injFile) ? fs.statSync(injFile).mtimeMs : 0);
if (!injuries.gen || injAge > 30 * 60 * 1000) {
  const INJ_CODE = { 'Out': 'out', 'Day-To-Day': 'dtd', 'Doubtful': 'doubtful', 'Questionable': 'questionable', 'Probable': 'probable' };
  const byId = {}, byName = {};
  for (const t of teamList) {
    const j = await get(`${BASE}/teams/${t.id}/roster`);
    ((j && j.athletes) || []).forEach(a => {
      const first = (a.injuries || [])[0];
      const code = first ? INJ_CODE[first.status] : null;
      if (!code || !a.id) return;
      byId[String(a.id)] = code;
      byName[(t.abbreviation + '|' + (a.fullName || a.displayName || '')).toLowerCase()] = code;
    });
    await sleep(120);
  }
  if (Object.keys(byId).length) {
    injuries = { gen: new Date().toISOString(), s: byId, n: byName };
    wr(injFile, injuries);
  }
}
console.log('injuries', Object.keys(injuries.s || {}).length, 'statuses', JSON.stringify(
  Object.values(injuries.s || {}).reduce((o, v) => (o[v] = (o[v] || 0) + 1, o), {})));

/* 3. scoreboards */
const boards = {};
for (const d of etDays) {
  const j = await get(`${BASE}/scoreboard?dates=${d}`);
  if (j) { wr(T + 'sb_' + d + '.json', j); boards[d] = j; }
  await sleep(120);
}
const games = [];
Object.values(boards).forEach(j => (j.events || []).forEach(ev => games.push(boardGame(ev))));
const uniq = new Map(games.map(g => [g.id, g]));
console.log('scoreboards', Object.keys(boards).length, 'games', uniq.size, 'final', [...uniq.values()].filter(g => g.state === 'post').length);

/* 4. quarter lines for every game we saw (merged into the season file) */
const lines = rd(T + 'lines.json', {});
[...uniq.values()].forEach(g => {
  if (!g.home || !g.away) return;
  lines[g.id] = { date: g.date, state: g.state, detail: g.detail, day: g.day, home: g.home, away: g.away };
});
wr(T + 'lines.json', lines);

/* 5. box scores for finished games in the Cairo window (skips ones already stored) */
const boxes = rd(T + 'box.json', {});
const want = [...uniq.values()].filter(g => g.state === 'post' && cairoDays.includes(cairoKey(new Date(g.date))));
let fetched = 0;
for (const g of want) {
  const have = boxes[g.id];
  if (have && have.state === 'post' && have.pl && have.pl.home && have.pl.home.length) continue;
  const sum = await get(`${BASE}/summary?event=${g.id}`);
  if (sum) { const b = boxFrom(sum, g.id); if (b) { boxes[g.id] = b; fetched++; } }
  await sleep(140);
}
wr(T + 'box.json', boxes);
console.log('box scores', Object.keys(boxes).length, 'fetched now', fetched, 'wanted', want.length);

/* 6. standings */
const stand = await get(`${WEBV2}/standings?region=us&lang=en&contentorigin=espn&type=0&season=${SEASON}&seasontype=${SEASONTYPE}&_=${Date.now()}`);
if (stand && stand.children) wr(T + 'nba_stand.json', stand);
console.log('standings', stand && stand.children ? 'ok' : 'FAILED');

/* 7. team schedules */
fs.mkdirSync(T + 'sched', { recursive: true });
let schedOk = 0;
const playedDays = new Set();
for (const t of teamList) {
  const j = await get(`${BASE}/teams/${t.id}/schedule`);
  if (j && j.events) {
    wr(T + 'sched/' + t.id + '.json', j); schedOk++;
    j.events.forEach(ev => {
      const c = (ev.competitions || [])[0] || {}, ty = ((c.status || {}).type) || {};
      if (ty.state === 'post' && ev.date) playedDays.add(etKey(new Date(ev.date)));
    });
  }
  await sleep(110);
}
console.log('team schedules', schedOk, '/', teamList.length);

/* quarter lines for every played game of the season. A data folder that already holds the
   season's scoreboards costs nothing here; a fresh clone sweeps them once (~2 min). */
let swept = 0;
for (const d of [...playedDays].sort()) {
  if (boards[d] || fs.existsSync(T + 'sb_' + d + '.json')) continue;
  const j = await get(`${BASE}/scoreboard?dates=${d}`);
  if (j) {
    wr(T + 'sb_' + d + '.json', j);
    (j.events || []).forEach(ev => {
      const g = boardGame(ev);
      if (g.home && g.away) lines[g.id] = { date: g.date, state: g.state, detail: g.detail, day: g.day, home: g.home, away: g.away };
    });
    swept++;
  }
  await sleep(90);
}
if (swept) wr(T + 'lines.json', lines);
console.log('season scoreboard sweep', swept, 'days, quarter lines', Object.keys(lines).length);

/* 8. player season stats (all athletes with a line, 5 pages) */
let namesByCat = {};
const pstats = {};
let seasonLabel = '2026-27 regular season';
for (let page = 1; page <= 6; page++) {
  const j = await get(`${CORE}/statistics/byathlete?region=us&lang=en&contentorigin=espn&isqualified=false&page=${page}&limit=100&sort=offensive.avgPoints%3Adesc&season=${SEASON}&seasontype=${SEASONTYPE}`);
  if (!j || !j.athletes) break;
  if (j.categories) j.categories.forEach(c => { namesByCat[c.name] = c.names; });
  if (j.currentSeason && j.currentSeason.displayName) seasonLabel = j.currentSeason.displayName + ' regular season';
  j.athletes.forEach(a => {
    const flat = flatAthlete(a, namesByCat);
    pstats[a.athlete.id] = { name: a.athlete.displayName, team: a.athlete.teamShortName || '', ...flat };
  });
  if (!j.pagination || page >= j.pagination.pages) break;
  await sleep(150);
}
if (Object.keys(pstats).length) wr(T + 'pstats.json', pstats);
console.log('player stat lines', Object.keys(pstats).length, seasonLabel);

/* 9. leaders and ladders (ESPN's qualified players) */
const CATS = [['Points', 'offensive.avgPoints'], ['Rebounds', 'general.avgRebounds'], ['Assists', 'offensive.avgAssists'],
  ['Steals', 'defensive.avgSteals'], ['Blocks', 'defensive.avgBlocks'], ['Three-pointers', 'offensive.avgThreePointFieldGoalsMade']];
const leaders = {};
for (const [label, key] of CATS) {
  const j = await get(`${CORE}/statistics/byathlete?region=us&lang=en&contentorigin=espn&isqualified=true&page=1&limit=12&sort=${encodeURIComponent(key + ':desc')}&season=${SEASON}&seasontype=${SEASONTYPE}`);
  if (!j || !j.athletes) continue;
  if (j.categories) j.categories.forEach(c => { namesByCat[c.name] = c.names; });
  const field = key.split('.')[1];
  leaders[label] = {
    key,
    rows: j.athletes.map(a => {
      const flat = flatAthlete(a, namesByCat);
      return { name: a.athlete.displayName, team: a.athlete.teamShortName || '', gp: String(flat.gamesPlayed == null ? '' : Math.round(flat.gamesPlayed)), val: r1(flat[field]) == null ? '' : r1(flat[field]).toFixed(1) };
    }).slice(0, 10)
  };
  await sleep(150);
}
if (Object.keys(leaders).length) wr(T + 'leaders.json', leaders);
console.log('leader tables', Object.keys(leaders).length);

const ladderOf = (label, sortKey) => {
  const rows = (leaders[label] || { rows: [] }).rows.slice(0, 5);
  return rows.map(r => {
    const id = Object.keys(pstats).find(k => pstats[k].name === r.name && (pstats[k].team === r.team || !pstats[k].team)) || '';
    return { name: r.name, team: r.team, gp: r.gp, val: r.val, id, head: id ? `https://a.espncdn.com/i/headshots/nba/players/full/${id}.png` : '' };
  });
};
const ladders = { points: ladderOf('Points'), assists: ladderOf('Assists') };
wr(T + 'ladders.json', ladders);

/* 10. derived: player pages + team stat tables */
const players = {};
Object.entries(rostersBio).forEach(([ab, t]) => {
  (t.players || []).forEach(p => {
    const s = pstats[p.id];
    const rec = { n: p.n, t: ab, p: p.p || '', j: p.j || '' };
    if (p.h) rec.h = p.h;
    if (p.w) rec.w = p.w;
    if (p.age) rec.age = p.age;
    if (p.exp) rec.exp = p.exp;
    if (p.col) rec.col = p.col;
    if (s) {
      rec.gp = s.gamesPlayed; rec.min = r1(s.avgMinutes); rec.ppg = r1(s.avgPoints); rec.rpg = r1(s.avgRebounds);
      rec.apg = r1(s.avgAssists); rec.spg = r1(s.avgSteals); rec.bpg = r1(s.avgBlocks); rec.to = r1(s.avgTurnovers);
      rec.dd = s.doubleDouble; rec.td = s.tripleDouble;
      rec.fgp = s.fieldGoalsAttempted ? r1(s.fieldGoalPct) : null;
      rec.tpp = s.threePointFieldGoalsAttempted ? r1(s.threePointFieldGoalPct) : null;
      rec.ftp = s.freeThrowsAttempted ? r1(s.freeThrowPct) : null;
    }
    players[p.id] = rec;
  });
});
wr(T + 'players.json', players);

const tstats = { season: seasonLabel, source: 'ESPN', teams: {} };
Object.entries(rostersBio).forEach(([ab, t]) => {
  const rows = [], noStats = [];
  (t.players || []).forEach(p => {
    const s = pstats[p.id];
    if (!s || s.gamesPlayed == null) { noStats.push(p.n); return; }
    rows.push([p.n, Math.round(s.gamesPlayed), r1(s.avgPoints), r1(s.avgRebounds), r1(s.avgAssists), r1(s.avgSteals), r1(s.avgBlocks)]);
  });
  rows.sort((a, b) => (b[2] || 0) - (a[2] || 0));
  tstats.teams[ab] = { noStats: noStats.length, rows };
});
wr(T + 'teamstats.json', tstats);
console.log('players', Object.keys(players).length, 'team stat tables', Object.keys(tstats.teams).length);

/* 11. images: team logos and the headshots the ladders show, inlined as data URIs so the
   page carries no CDN URLs. The small optimised copies committed in build/assets are used
   when present; otherwise they are downloaded from ESPN and resized by ESPN's own combiner. */
const ASSETS = new URL('./assets/', import.meta.url).pathname;
async function dataURI(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'image/*' } });
  if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + url);
  const ct = r.headers.get('content-type') || 'image/png';
  return 'data:' + ct + ';base64,' + Buffer.from(await r.arrayBuffer()).toString('base64');
}
const seeded = {};
['logos', 'avs'].forEach(k => { try { seeded[k] = JSON.parse(fs.readFileSync(ASSETS + k + '.json', 'utf8')); } catch (e) { seeded[k] = null; } });

if (seeded.logos && Object.keys(seeded.logos).length) {
  wr(T + 'logos.json', seeded.logos);
  console.log('team logos from build/assets', Object.keys(seeded.logos).length);
} else {
  const logos = {};
  for (const t of teamList) {
    const ab = t.abbreviation;
    try { logos[ab] = await dataURI(`https://a.espncdn.com/combiner/i?img=/i/teamlogos/nba/500/${ab.toLowerCase()}.png&w=64&h=64&scale=crop&cquality=80`); }
    catch (e) { fails.push('logo ' + ab + ' :: ' + e.message); }
    await sleep(60);
  }
  if (Object.keys(logos).length) { wr(T + 'logos.json', logos); console.log('team logos downloaded', Object.keys(logos).length); }
}

if (seeded.avs && Object.keys(seeded.avs).length) {
  wr(T + 'avs.json', seeded.avs);
  console.log('player headshots from build/assets', Object.keys(seeded.avs).length);
} else {
  const avs = {}, ids = new Set();
  Object.values(ladders).forEach(rows => (rows || []).forEach(r => { if (r.id) ids.add(r.id); }));
  for (const id of ids) {
    try { avs[id] = await dataURI(`https://a.espncdn.com/combiner/i?img=/i/headshots/nba/players/full/${id}.png&w=96&h=96&scale=crop&cquality=80`); }
    catch (e) { fails.push('headshot ' + id + ' :: ' + e.message); }
    await sleep(60);
  }
  if (Object.keys(avs).length) { wr(T + 'avs.json', avs); console.log('player headshots downloaded', Object.keys(avs).length); }
}

/* summary */
const finalCount = Object.values(tstats.teams).reduce((n, t) => n + t.rows.length, 0);
console.log('done. http calls', calls, 'failures', fails.length);
if (fails.length) console.log('failures:\n' + fails.slice(0, 10).join('\n'));
