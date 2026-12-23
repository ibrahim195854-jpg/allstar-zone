import fs from 'fs';
import { buildStatic } from './static.mjs';

const rd = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const T = (process.env.NBA_DATA || '/tmp').replace(/\/?$/, '/');
const DIR = new URL('.', import.meta.url).pathname;
const OUT = process.env.NBA_OUT || '/downloads/nba.html';
const LOGO = ab => `https://a.espncdn.com/i/teamlogos/nba/500/${String(ab).toLowerCase()}.png`;

function comp(c) {
  let rec = '';
  (c.records || []).forEach(r => { if (r.name === 'overall') rec = r.summary; });
  return {
    id: c.team.id, abbr: c.team.abbreviation, name: c.team.displayName,
    short: c.team.shortDisplayName || c.team.name,
    logo: c.team.logo || LOGO(c.team.abbreviation),
    score: c.score == null ? null : String(typeof c.score === 'object' ? (c.score.displayValue || c.score.value) : c.score),
    winner: !!c.winner, record: rec, home: c.homeAway === 'home'
  };
}
function event(ev) {
  const c0 = (ev.competitions || [])[0] || {};
  const ty = ((c0.status || {}).type) || {};
  const st = c0.status || {};
  const o = { id: ev.id, date: ev.date, state: ty.state || 'pre', period: st.period || 0, clock: st.displayClock || '', home: null, away: null };
  const bcn = ((c0.broadcasts || []).map(x => (x.names || [])[0]).filter(Boolean));
  o.tv = bcn.length ? bcn[0] : '';
  o.venue = (c0.venue && c0.venue.fullName) || '';
  (c0.competitors || []).forEach(c => { const n = comp(c); if (n.home) o.home = n; else o.away = n; });
  return o;
}
function teamSched(json, teamId) {
  const out = [];
  (json.events || []).forEach(ev => {
    const c0 = (ev.competitions || [])[0] || {};
    const ty = ((c0.status || {}).type) || {};
    const st = c0.status || {};
    let us = null, them = null;
    (c0.competitors || []).forEach(c => {
      const n = comp(c);
      if (String(c.team.id) === String(teamId)) us = n; else them = n;
    });
    if (!us || !them) return;
    out.push({ date: ev.date, state: ty.state || 'pre', period: st.period || 0, us, them, home: us.home, result: us.winner ? 'W' : (them.winner ? 'L' : null) });
  });
  out.sort((a, b) => new Date(a.date) - new Date(b.date));
  return {
    recent: out.filter(g => g.state === 'post').slice(-10).reverse(),
    next: out.filter(g => g.state !== 'post')[0] || null
  };
}
function standings(json) {
  const out = { east: [], west: [] };
  (json.children || []).forEach(ch => {
    const key = /east/i.test(ch.name) ? 'east' : (/west/i.test(ch.name) ? 'west' : null);
    if (!key) return;
    out[key] = ((ch.standings || {}).entries || []).map(e => {
      const g = {}; (e.stats || []).forEach(s => { g[s.name] = s.displayValue; });
      return {
        id: e.team.id, abbr: e.team.abbreviation, name: e.team.displayName,
        short: e.team.shortDisplayName || e.team.name,
        logo: (e.team.logos && e.team.logos[0] && e.team.logos[0].href) || LOGO(e.team.abbreviation),
        seed: parseInt(g.playoffSeed || g.rank || '99', 10),
        w: g.wins || '-', l: g.losses || '-',
        pct: g.winPercent || g.leagueWinPercent || '-',
        gb: g.gamesBehind || '-', streak: g.streak || '-'
      };
    }).sort((a, b) => a.seed - b.seed);
  });
  return out;
}

/* same day windows fetch.mjs refreshes */
const dayKeyIn = (d, tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d).replace(/-/g, '');
const nowD = new Date();
const shift = off => { const d = new Date(nowD); d.setUTCDate(d.getUTCDate() + off); return d; };
const ET_DAYS = [-4, -3, -2, -1, 0, 1, 2, 3].map(off => dayKeyIn(shift(off), 'America/New_York'));
const CAIRO_DAYS = [-3, -2, -1, 0, 1, 2, 3].map(off => dayKeyIn(shift(off), 'Africa/Cairo'));
const cairo = d => dayKeyIn(new Date(d), 'Africa/Cairo');
let allEvents = [];
ET_DAYS.forEach(d => {
  try { (rd(T + 'sb_' + d + '.json').events || []).forEach(ev => allEvents.push(event(ev))); } catch (e) { }
});
const days = {};
CAIRO_DAYS.forEach(cd => {
  days[cd] = allEvents.filter(g => cairo(g.date) === cd).sort((a, b) => new Date(a.date) - new Date(b.date));
});
const teamMeta = {};
(rd(T + 'nba_teams.json').sports[0].leagues[0].teams || []).forEach(t => {
  teamMeta[t.team.abbreviation] = [t.team.id, t.team.shortDisplayName || t.team.name, t.team.displayName];
});

const seasonMap = new Map();
fs.readdirSync(T + 'sched').forEach(f => {
  let j; try { j = rd(T + 'sched/' + f); } catch (e) { return; }
  (j.events || []).forEach(ev => {
    const c0 = (ev.competitions || [])[0] || {};
    const ty = ((c0.status || {}).type) || {};
    if (!ty.state) return;
    const stateNum = ty.state === 'post' ? 2 : (ty.state === 'in' ? 1 : 0);
    let a = null, h = null;
    (c0.competitors || []).forEach(c => {
      const sc = c.score == null ? null : (typeof c.score === 'object' ? (c.score.displayValue || String(c.score.value)) : String(c.score));
      if (c.homeAway === 'home') h = [c.team.abbreviation, sc]; else a = [c.team.abbreviation, sc];
    });
    if (!a || !h) return;
    seasonMap.set(ev.id, [Math.floor(new Date(ev.date).getTime() / 1000), stateNum, a[0], h[0], a[1], h[1], ev.id]);
  });
});
const season = Array.from(seasonMap.values()).sort((x, y) => x[0] - y[0]);

const teams = {};
fs.readdirSync(T + 'sched').forEach(f => {
  const id = f.replace('.json', '');
  try { teams[id] = teamSched(rd(T + 'sched/' + f), id); } catch (e) { }
});

/* quarter lines for every finished game, from the scoreboard sweep */
const linesRaw = rd(T + 'lines.json');
const lines = {};
Object.entries(linesRaw).forEach(([id, v]) => {
  if (v.state !== 'post') return;
  const num = arr => (arr || []).map(x => Number(x)).filter(n => !isNaN(n));
  const a = num(v.away && v.away.lines), h = num(v.home && v.home.lines);
  if (a.length >= 4 && h.length >= 4) lines[id] = [a, h];
});

/* only keep box scores for games the rendered day blocks show, so a build from a fresh
   data folder produces the same page as one from a folder with older history */
const boxesAll = rd(T + 'box.json');
const windowIds = new Set();
Object.values(days).forEach(list => (list || []).forEach(g => windowIds.add(String(g.id))));
const boxesWindow = {};
windowIds.forEach(id => { if (boxesAll[id]) boxesWindow[id] = boxesAll[id]; });

const snapshot = {
  generatedAt: new Date().toISOString(),
  ladders: rd(T + 'ladders.json'),
  rosters: rd(T + 'rosters.json'),
  players: rd(T + 'players.json'),
  tstats: rd(T + 'teamstats.json'),
  avatars: rd(T + 'avs.json'),
  lines,
  boxes: boxesWindow,
  leaders: rd(T + 'leaders.json'),
  injuries: rd(T + 'injuries.json', {}),
  days,
  season,
  teamMeta,
  standings: standings(rd(T + 'nba_stand.json')),
  teams,
  champs: rd(DIR + 'champions.json')
};

let tpl = ['p1.html', 'p2.html', 'p3.html'].map(f => fs.readFileSync(DIR + f, 'utf8')).join('\n');
const logosJson = rd(T + 'logos.json');
if (!tpl.includes('/*__LOGOS__*/')) throw new Error('logo placeholder missing');
const logoCss = Object.keys(logosJson).sort().map(ab => '.tl-' + ab + '{background-image:url("' + logosJson[ab] + '")}').join('\n');
const avJson = rd(T + 'avs.json');
const avCss = Object.keys(avJson).map(id => '.av-' + id + '{background-image:url("' + avJson[id] + '")}').join('\n');
tpl = tpl.replace('/*__LOGOS__*/', () => logoCss + '\n' + avCss);
const staticHtml = buildStatic(snapshot);
if (!tpl.includes('<!--__STATIC__-->')) throw new Error('static placeholder missing');
const tplStatic = tpl.replace('<!--__STATIC__-->', () => '<!--SS-->' + staticHtml + '<!--SE-->');
/* player tables are baked into the static document; drop them from the runtime JSON */
const jsonSnap = JSON.parse(JSON.stringify(snapshot));
Object.keys(jsonSnap.boxes || {}).forEach(k => { delete jsonSnap.boxes[k].pl; });
const json = JSON.stringify(jsonSnap);
if (!tpl.includes('/*__SNAPSHOT__*/null')) throw new Error('placeholder missing');
/* the payload: its own file, named after this build so a cached copy can never be paired with a newer page */
const STAMP = String(snapshot.generatedAt || Date.now()).replace(/[^0-9A-Za-z]/g, '');
const PAYLOAD = 'data-' + STAMP + '.js';
const OUTDIR = OUT.replace(/\/[^/]+$/, '');
if (OUTDIR && OUTDIR !== OUT) {
  for (const f of fs.readdirSync(OUTDIR)) {
    if (/^data-[0-9A-Za-z]+\.js$/.test(f) && f !== PAYLOAD) fs.rmSync(OUTDIR + '/' + f);
  }
  fs.writeFileSync(OUTDIR + '/' + PAYLOAD, 'window.SNAPSHOT=' + json + ';\n');
}
/* the heavy static blocks are the no-JavaScript document: a browser with JS skips them and the app
   draws the same content from the payload, so 78,000 dead nodes never get built */
function wrapNoScript(h) {
  const a = h.indexOf('<section class="sblock" id="seasonSec">');
  const b = h.indexOf('<!--SE-->');
  if (a < 0 || b < 0 || b < a) return h;
  return h.slice(0, a) + '<noscript>' + h.slice(a, b) + '</noscript>' + h.slice(b);
}
const html = wrapNoScript(tplStatic.replace('/*__SNAPSHOT__*/null', () => 'null').replace('__PAYLOAD__', () => PAYLOAD));
fs.writeFileSync(OUT, html);
console.log('payload', PAYLOAD, fs.existsSync(OUTDIR + '/' + PAYLOAD) ? fs.statSync(OUTDIR + '/' + PAYLOAD).size : 'MISSING');
console.log('season games', season.length, 'played', season.filter(g => g[1] === 2).length, 'upcoming', season.filter(g => g[1] !== 2).length);
console.log('teams', Object.keys(teams).length, 'cairo days', Object.keys(days).map(k => k + ':' + days[k].length).join(' '),
  'east', snapshot.standings.east.length, 'west', snapshot.standings.west.length);
console.log('static bytes', staticHtml.length, 'total bytes', html.length);
