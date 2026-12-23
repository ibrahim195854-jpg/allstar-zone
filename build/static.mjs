/* Builds the pre-rendered (no-JavaScript) document from the same snapshot the app uses. */
const TZ = 'Africa/Cairo';
const LOGO = ab => `https://a.espncdn.com/i/teamlogos/nba/500/${String(ab).toLowerCase()}.png`;

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const dayKey = d => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(d)).replace(/-/g, '');
const anchor = key => new Date(Date.UTC(+key.slice(0, 4), (+key.slice(4, 6)) - 1, +key.slice(6, 8), 10, 0, 0));
const fmtDay = key => new Intl.DateTimeFormat('en-US', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ }).format(anchor(key));
const fmtTime = iso => new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ }).format(new Date(iso));
const fmtShort = iso => new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short', timeZone: TZ }).format(new Date(iso));
const monthLabel = key => new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: TZ })
  .format(new Date(Date.UTC(+key.slice(0, 4), (+key.slice(4, 6)) - 1, 15, 10, 0, 0)));

export function buildStatic(snapshot) {
  const meta = snapshot.teamMeta || {};
  const name = ab => (meta[ab] && meta[ab][1]) || ab;
  const full = ab => (meta[ab] && meta[ab][2]) || name(ab);
  /* championships: the same baked numbers the app uses, printed for a reader without JavaScript */
  const champs = snapshot.champs || { seasons: [], totals: {} };
  const chTot = ab => champs.totals[ab] || { t: 0, r: 0, f: 0, c: 0 };
  const chBox = ab => { const r = chTot(ab);
    const trophy = `<svg class="chtrophy" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10v3.6a5 5 0 0 1-10 0V4Z"/><path d="M7 5.4H4.6A2.4 2.4 0 0 0 7 9.8"/><path d="M17 5.4h2.4A2.4 2.4 0 0 1 17 9.8"/><path d="M12 12.6V16"/><path d="M10 16h4l1 3H9z"/></svg>`;
    return `<div class="chbox"><div class="chbh">Championships</div><div class="chbrow">` +
      `<div class="chc"><b>${r.t}${trophy}</b><i>Titles</i></div><div class="chc"><b>${r.r}</b><i>Runner-up</i></div>` +
      `<div class="chc"><b>${r.c}</b><i>Conference</i></div><div class="chc"><b>${r.f}</b><i>Finals</i></div>` +
      `</div></div>`; };
  const chSide = (ab, hist) => (meta[ab]
    ? `<a class="chlnk" href="#team-${esc(ab)}"><span class="lgimg tl-${esc(ab)}"></span>${esc(hist)}</a>`
    : `<span class="cdef">${esc(hist)}</span>`);
  const champHtml = champs.seasons.length
    ? `<p class="chsrc">NBA champions list, 1946-47 to today</p>` +
      `<div class="chtblwrap"><table class="chtbl"><thead><tr><th>Season</th><th>Champion</th><th>Runner-up</th><th>Result</th></tr></thead><tbody>` +
      champs.seasons.slice().reverse().map(g => `<tr><td class="se">${esc(g.s)}</td><td class="ch">${chSide(g.c, g.cn)}</td>` +
        `<td class="ru"><i class="chvs">vs</i>${chSide(g.r, g.rn)}</td><td class="rs">${esc(g.res)}</td></tr>`).join('') +
      `</tbody></table></div>` : '';

  const st = snapshot.standings || { east: [], west: [] };
  const byAbbr = {};
  ['east', 'west'].forEach(k => (st[k] || []).forEach(e => { byAbbr[e.abbr] = { e, conf: k }; }));

  const lg = ab => (snapshot.logos && snapshot.logos[ab]) || LOGO(ab);
  const lines = snapshot.lines || {};
  const boxes = snapshot.boxes || {};
  const leaders = snapshot.leaders || {};
  const teamsById = snapshot.teams || {};
  const avatars = snapshot.avatars || {};
  /* a player headshot: ESPN's CDN path is keyed by the id the snapshot already carries, and
     the team logo underneath is the fallback when the photo is missing or fails */
  const HS = (id, w) => 'https://a.espncdn.com/combiner/i?img=/i/headshots/nba/players/full/' +
    encodeURIComponent(String(id)) + '.png&w=' + w + '&h=' + w + '&scale=crop&cquality=80';
  const av = (id, t, w) => `<span class="pav${avatars[String(id)] ? ' av-' + esc(id) : ''}">` +
    `<span class="pavfb"><span class="lgimg tl-${esc(t)}"></span></span>` +
    `<img class="pavi" alt="" loading="lazy" decoding="async" src="${esc(HS(id, w || 200))}" onerror="this.remove()"></span>`;
  /* ---- player pages ---- */
  const players = snapshot.players || {};
  const pidx = {};
  Object.keys(players).forEach(id => { const p = players[id]; pidx[p.t + '|' + p.n] = id; });
  const plId = (abbr, nm) => pidx[(abbr || '') + '|' + nm] || null;
  const plk = (abbr, nm) => { const id = plId(abbr, nm); return id ? `<a class="plk" href="#p-${esc(id)}">${esc(nm)}</a>` : esc(nm); };
  /* injury marker: the title is filled in by the page once it knows the language */
  const INJ = (snapshot.injuries && snapshot.injuries.s) || {};
  const INJN = (snapshot.injuries && snapshot.injuries.n) || {};
  const injMark = (abbr, nm) => {
    const id = plId(abbr, nm);
    let code = id ? INJ[id] : null;
    if (!code) code = INJN[((abbr || '') + '|' + nm).toLowerCase()];
    return code ? `<span class="inj inj-${code}" data-inj="${code}" role="img"></span>` : '';
  };
  const pv = v => (v == null || v === '' ? '\u2013' : Number(v).toFixed(1));
  const tlk = (ab, inner) => {
    const id = (meta[ab] || [])[0] || '';
    return `<a class="tlk" href="#team-${esc(ab)}" data-team="${esc(id)}" data-abbr="${esc(ab)}">${inner}</a>`;
  };
  const seasonNote = (snapshot.tstats && snapshot.tstats.season) || '2026-27 regular season';
  function plCard(id, p) {
    const has = p.gp != null;
    const meta = [full(p.t), p.p || '', p.j ? '#' + p.j : ''].filter(Boolean).join(' \u00b7 ');
    const bio = [p.h, p.w, p.age ? 'Age ' + p.age : '', (p.exp === '0' ? 'Rookie' : (p.exp ? p.exp + ' yrs' : '')), p.col]
      .filter(Boolean).join(' \u00b7 ');
    const tiles = has ? [['Points', p.ppg], ['Rebounds', p.rpg], ['Assists', p.apg], ['Steals', p.spg], ['Blocks', p.bpg]]
      .map(x => `<div class="ptile"><b>${esc(pv(x[1]))}</b><i>${esc(x[0])}</i></div>`).join('') : '';
    const tbl = has
      ? `<div class="pnote">${esc(seasonNote)} \u00b7 ESPN</div>` +
        `<table class="ptbl"><thead><tr><th>GP</th><th>MPG</th><th>FG%</th><th>3P%</th><th>FT%</th><th>TO</th><th>DD</th><th>TD</th></tr></thead><tbody><tr>` +
        `<td>${esc(Math.round(p.gp))}</td><td>${esc(pv(p.min))}</td><td>${esc(pv(p.fgp))}</td><td>${esc(pv(p.tpp))}</td>` +
        `<td>${esc(pv(p.ftp))}</td><td>${esc(pv(p.to))}</td>` +
        `<td>${esc(p.dd == null ? '\u2013' : Math.round(p.dd))}</td><td>${esc(p.td == null ? '\u2013' : Math.round(p.td))}</td>` +
        `</tr></tbody></table>`
      : `<div class="pempty">No ESPN stat line for this player yet this season.</div>`;
    return `<div class="psheet" id="p-${esc(id)}"><div class="pbar"><span class="ptitle">Player</span>` +
      `<a class="pclose" href="#p-none" aria-label="Close">\u2715</a></div>` +
      `<div class="pinner"><div class="phead">${av(id, p.t, 200)}` +
      `<div><div class="pname">${esc(p.n)}</div><div class="pmeta">${esc(meta)}</div>` +
      (bio ? `<div class="pbio">${esc(bio)}</div>` : '') + `</div></div>` +
      (tiles ? `<div class="ptiles">${tiles}</div>` : '') + tbl +
      `<a class="pteamlink" href="#team-${esc(p.t)}">${esc(full(p.t))} team page \u203a</a></div></div>`;
  }

  const ord = n => {
    const v = n % 100, sfx = ['th', 'st', 'nd', 'rd'];
    return n + (sfx[(v - 20) % 10] || sfx[v] || sfx[0]);
  };
  const confName = k => (k === 'east' ? 'East' : 'West');
  const qText = id => {
    const L = lines[id];
    if (!L) return '';
    const a = L[0], h = L[1], n = Math.max(a.length, h.length), parts = [];
    for (let i = 0; i < n; i++) {
      const lab = i < 4 ? 'Q' + (i + 1) : 'OT' + (i - 3);
      parts.push(`<span><b>${lab}</b> ${a[i] == null ? '-' : a[i]}-${h[i] == null ? '-' : h[i]}</span>`);
    }
    return `<span class="qlist">${parts.join(' ')}</span>`;
  };
  const last5 = ab => {
    const o = byAbbr[ab] || {};
    const t = o.e ? (teamsById[String(o.e.id)] || {}) : {};
    return (t.recent || []).slice(0, 5).map(g => g.result || '?');
  };
  const recOf = ab => { const o = byAbbr[ab]; return (o && o.e && o.e.w != null && o.e.l != null) ? o.e.w + '-' + o.e.l : ''; };
  function preview(g) {
    const A = g[2], H = g[3], ep = g[0];
    const row = ab => {
      const o = byAbbr[ab] || {}, e = o.e;
      const rec = e ? e.w + '-' + e.l : '–';
      const seed = e ? ord(e.seed) + ' in the ' + confName(o.conf) : '';
      const l5 = last5(ab);
      const wl = l5.length
        ? `<span class="wl">${l5.map(r => `<i class="${r === 'W' ? 'W' : 'L'}">${esc(r)}</i>`).join(' ')}</span>`
        : '<span class="wl">none yet</span>';
      return `<div class="pvline"><b>${esc(ab)}</b><span class="pvt">${esc(rec)}` +
        (seed ? ` · ${esc(seed)}` : '') + ` · Last 5 ${wl}</span></div>`;
    };
    const hits = season.filter(x => x[1] === 2 && ((x[2] === A && x[3] === H) || (x[2] === H && x[3] === A)) && x[0] < ep);
    let met;
    if (!hits.length) met = 'First meeting this season.';
    else {
      const m = hits[hits.length - 1];
      met = `Earlier this season: ${esc(fmtShort(new Date(m[0] * 1000).toISOString()))} · ` +
        `${esc(name(m[2]))} ${esc(m[4])}, ${esc(name(m[3]))} ${esc(m[5])}`;
    }
    return `<details class="pv"><summary>Preview</summary>${row(A)}${row(H)}<div class="pvmet">${met}</div></details>`;
  }
  /* the five columns a phone shows first; the rest are a swipe away */
  const PCOLS = [['MIN', 'min'], ['PTS', 'pts'], ['REB', 'reb'], ['AST', 'ast'], ['TO', 'to'],
    ['STL', 'stl'], ['BLK', 'blk'], ['FG', 'fg'], ['3P', 'tp'], ['FT', 'ft'], ['+/-', 'pm']];
  function ptab(team, rows) {
    if (!rows || !rows.length) return '';
    const cell = v => {
      const t = v == null || v === '' ? '-' : String(v);
      return `<td${t === '0' ? ' class="z"' : ''}>${esc(t)}</td>`;
    };
    const line = r => `<tr><td class="pn"><span class="lgimg tl-${esc(team.ab)} xs"></span>${plk(team.ab, r.n)}${injMark(team.ab, r.n)}</td>` + PCOLS.map(c => cell(r[c[1]])).join('') + '</tr>';
    const st = rows.filter(r => r.s), bn = rows.filter(r => !r.s);
    return `<section class="pteam"><div class="pth"><span class="lgimg tl-${esc(team.ab)}"></span>` +
      `<span class="ptn">${tlk(team.ab, esc(full(team.ab)))}</span><span class="pts">${esc(team.score)}</span></div>` +
      `<div class="ptscroll"><div class="ptwrap"><table class="ptab"><thead><tr><th class="pn" data-i18n="bPlayer">Player</th>` +
      PCOLS.map(c => `<th>${esc(c[0])}</th>`).join('') + '</tr></thead><tbody>' +
      (st.length ? `<tr class="grp"><td colspan="12"><span class="glab" data-i18n="bStarters">Starters</span></td></tr>` + st.map(line).join('') : '') +
      (bn.length ? `<tr class="grp"><td colspan="12"><span class="glab" data-i18n="bBench">Bench</span></td></tr>` + bn.map(line).join('') : '') +
      '</tbody></table></div></div></section>';
  }
  function boxCard(b, compact) {
    const a = b.away, h = b.home;
    const n = Math.max((a.lines || []).length, (h.lines || []).length);
    const heads = Array.from({ length: n }, (_, i) => `<th>${i < 4 ? 'Q' + (i + 1) : 'OT' + (i - 3)}</th>`).join('');
    const qrow = (t, lose) => `<tr><td>${tlk(t.ab, esc(t.ab))}</td>` +
      Array.from({ length: n }, (_, i) => `<td>${esc((t.lines || [])[i] == null ? '-' : (t.lines || [])[i])}</td>`).join('') +
      `<td class="tot${lose ? ' lose' : ''}">${esc(t.score)}</td></tr>`;
    const as = Number(a.score), hs = Number(h.score);
    const decided = a.score != null && h.score != null && isFinite(as) && isFinite(hs) && as !== hs;
    const aLose = decided && as < hs, hLose = decided && hs < as;
    const tsRow = (t, side) => {
      const s2 = (b.ts && b.ts[side]) || {};
      const v = k => (s2[k] == null ? '–' : s2[k]);
      return `<tr><td>${tlk(t.ab, esc(t.ab))}</td><td>${esc(v('fieldGoalsMade-fieldGoalsAttempted'))}</td>` +
        `<td>${esc(v('fieldGoalPct'))}</td><td>${esc(v('threePointFieldGoalsMade-threePointFieldGoalsAttempted'))}</td>` +
        `<td>${esc(v('threePointFieldGoalPct'))}</td><td>${esc(v('freeThrowsMade-freeThrowsAttempted'))}</td>` +
        `<td>${esc(v('totalRebounds'))}</td><td>${esc(v('assists'))}</td><td>${esc(v('turnovers'))}</td></tr>`;
    };
    const topRow = (t, side) => {
      const rows = (b.top && b.top[side]) || [];
      if (!rows.length) return '';
      const items = rows.map(pp => `${esc(pp.n)} <b>${esc(pp.pts)}</b>` +
        (pp.reb ? ` <i>${esc(pp.reb)}r</i>` : '') + (pp.ast ? ` <i>${esc(pp.ast)}a</i>` : '')).join(' · ');
      return `<div class="bsc"><b><span class="lgimg tl-${esc(t.ab)}"></span>${tlk(t.ab, esc(t.ab))}</b><span>${items}</span></div>`;
    };
    const chip = (t, lose) => `<div class="btm"><span class="lgimg tl-${esc(t.ab)}"></span>` +
      `<span class="bab">${tlk(t.ab, esc(t.ab))}</span><span class="bsc2${lose ? ' lose' : ''}">${esc(t.score)}</span></div>`;
    return `<article class="bcard" id="box-${esc(b.id)}">` +
      `<div class="bhead">${chip(a, aLose)}<span class="bdiv"></span>${chip(h, hLose)}` +
      (b.state === 'in' ? '' : `<div class="bdate">${esc(fmtShort(b.date))}</div>`) + '</div>' +
      `<table class="bq"><thead><tr><th data-i18n="bTeam">Team</th>${heads}<th data-i18n="final">Final</th></tr></thead><tbody>${qrow(a, aLose)}${qrow(h, hLose)}</tbody></table>` +
      `<div class="bsec" data-i18n="bTotals">Team totals</div>` +
      `<table class="bst"><thead><tr><th data-i18n="bTeam">Team</th><th>FG</th><th>FG%</th><th>3P</th><th>3P%</th><th>FT</th><th>REB</th><th>AST</th><th>TO</th></tr></thead>` +
      `<tbody>${tsRow(a, 'away')}${tsRow(h, 'home')}</tbody></table>` +
      (compact
        ? `<div class="bsec" data-i18n="players">Players</div><div class="ptabs">` +
          ptab(a, (b.pl || {}).away) + ptab(h, (b.pl || {}).home) + `</div>`
        : `<div class="bsec" data-i18n="bTop">Top scorers</div>` + topRow(a, 'away') + topRow(h, 'home')) +
      `</article>`;
  }
  const LEADERS = [['Points', 'Points per game', 'points'], ['Rebounds', 'Rebounds per game', 'rebounds'],
    ['Assists', 'Assists per game', 'assists'], ['Steals', 'Steals per game', 'steals'],
    ['Blocks', 'Blocks per game', 'blocks'], ['Three-pointers', 'Three-pointers per game', 'threes']];
  function leaderTable(label, title, anchorId) {
    const rows = (leaders[label] && leaders[label].rows) || [];
    if (!rows.length) return '';
    const body = rows.map((r, i) => `<div class="rw"><span class="n">${i + 1}</span>` +
      `<span class="pl">${plk(r.team, r.name)}${injMark(r.team, r.name)}</span><span class="tm">` +
      (r.team ? `<span class="lgimg tl-${esc(r.team)} xs"></span>` : '') + `${r.team ? tlk(r.team, esc(r.team)) : ''}</span>` +
      `<span class="num mono">${esc(r.gp == null ? '–' : r.gp)}</span>` +
      `<span class="avg mono">${esc(r.val == null ? '–' : r.val)}</span></div>`).join('');
    return `<div class="ldblock"><h3 class="sh3" id="ld-${anchorId}">${esc(title)}</h3><div class="ld">` +
      `<div class="hd"><span class="n">#</span><span>Player</span><span>Team</span>` +
      `<span class="num">GP</span><span class="avg">Avg</span></div>${body}</div></div>`;
  }
  const leadersHtml = '<div class="ldgrid">' + LEADERS.map(x => leaderTable(x[0], x[1], x[2])).join('') + '</div>';


  /* ---- FotMob-style day view ---- */
  const daysMap = snapshot.days || {};
  /* The document describes the day its data was captured on, read off the snapshot rather than
     hard-coded. If the capture day holds no games at all (an off night, or a build that ran
     before the slate landed) open on the nearest day that does, so the pre-rendered page can
     never land on an empty slate. */
  const capKey = dayKey(snapshot.generatedAt);
  const gamesOn = k => ((daysMap[k] || []).length > 0);
  const dayShift = n => { const d = anchor(capKey); d.setUTCDate(d.getUTCDate() + n); return dayKey(d.toISOString()); };
  let todayKey = capKey;
  if (!gamesOn(todayKey)) {
    for (let i = 1; i <= 7 && !gamesOn(todayKey); i++) if (gamesOn(dayShift(i))) todayKey = dayShift(i);
    for (let i = -1; i >= -7 && !gamesOn(todayKey); i--) if (gamesOn(dayShift(i))) todayKey = dayShift(i);
  }
  const todayGames = daysMap[todayKey] || [];
  const captured = fmtDay(capKey) + ', ' + fmtTime(snapshot.generatedAt);
  const CHEV = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
  const BELL = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 1 0-12 0c0 6-2.5 7-2.5 7h17S18 14 18 8"/><path d="M10.3 20a2 2 0 0 0 3.4 0"/></svg>';

  function timeParts(iso) {
    const parts = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ }).formatToParts(new Date(iso));
    let h = '', m = '', p = '';
    parts.forEach(x => { if (x.type === 'hour') h = x.value; if (x.type === 'minute') m = x.value; if (x.type === 'dayPeriod') p = x.value.toUpperCase(); });
    return { t: h + ':' + m, p };
  }
  const keyAt = off => {
    const d = anchor(todayKey);
    d.setUTCDate(d.getUTCDate() + off);
    return dayKey(d.toISOString());
  };
  function chipLabel(off, key) {
    /* plain dates only, same as the app strip */
    const d = anchor(key);
    return new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short', timeZone: TZ }).format(d);
  }
  const stripHtml = '<div class="dstrip">' + [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6].map(off => {
    const k = keyAt(off), lab = chipLabel(off, k);
    if (!daysMap[k] || !daysMap[k].length) return `<span class="dc off">${esc(lab)}</span>`;
    return `<a class="dc${off === 0 ? ' on' : ''}" href="#d-${k}">${esc(lab)}</a>`;
  }).join('') + '</div>';

  function cardInner(g) {
    const a = g.away, h = g.home, live = g.state === 'in', done = g.state === 'post';
    const team = t => {
      if (!t) return '';
      const r = recOf(t.abbr);
      return `<div class="gteam">` + (r ? `<span class="grec">${esc(r)}</span>` : '') +
        `<span class="glogo lgimg tl-${esc(t.abbr)}"></span>` +
        `<span class="gname">${tlk(t.abbr, esc(name(t.abbr)))}</span></div>`;
    };
    let meta;
    if (live) {
      meta = `<span class="gscore live">${esc(a && a.score != null ? a.score : '-')}<em>-</em>${esc(h && h.score != null ? h.score : '-')}</span>` +
        `<span class="gtv live">${esc('Q' + g.period + (g.clock && g.clock !== '0.0' ? ' ' + g.clock : ''))} \u00b7 <span data-i18n="live">Live</span></span>`;
    } else if (done) {
      meta = `<span class="gscore">${esc(a && a.score != null ? a.score : '-')}<em>-</em>${esc(h && h.score != null ? h.score : '-')}</span><span class="gtv">Final</span>`;
    } else {
      const tp = timeParts(g.date);
      meta = `<span class="gtime">${esc(tp.t)}<i>${esc(tp.p)}</i></span>` + (g.tv ? `<span class="gtv">${esc(g.tv)}</span>` : '');
    }
    return `<div class="gteams">${team(a)}${team(h)}</div><div class="gmeta">${meta}</div>`;
  }
  function gameHead(g) {
    const a = g.away, h = g.home;
    if (!a || !h) return '';
    const done = g.state === 'post', live = g.state === 'in';
    const side = (t, cls) => `<div class="ghside ${cls}">` +
      (cls === 'aw' ? `<span class="mlogo lgimg tl-${esc(t.abbr)}"></span>` : '') +
      `<span class="ghn">${tlk(t.abbr, esc(full(t.abbr)))}</span>` +
      (recOf(t.abbr) ? `<span class="ghr">${esc(recOf(t.abbr))}</span>` : '') +
      (cls === 'hm' ? `<span class="mlogo lgimg tl-${esc(t.abbr)}"></span>` : '') + '</div>';
    let center;
    if (done || live) {
      center = `<div class="ghmid"><span class="ghs">${esc(a.score != null ? a.score : '-')}<em>-</em>${esc(h.score != null ? h.score : '-')}</span>` +
        (live ? '' : `<span class="ghst">Final</span>`) + '</div>';
    } else {
      const tp = timeParts(g.date);
      const d = new Intl.DateTimeFormat('en-US', { weekday: 'short', day: 'numeric', month: 'short', timeZone: TZ }).format(new Date(g.date));
      center = `<div class="ghmid"><span class="ghs">${esc(tp.t)}<em> </em>${esc(tp.p)}</span>` +
        `<span class="ghst">${esc(d)}</span></div>`;
    }
    const meta = [g.tv].filter(Boolean);
    return `<div class="ghead">${side(a, 'aw')}${center}${side(h, 'hm')}</div>` +
      (meta.length ? `<div class="ghmeta">${meta.map(x => `<span>${esc(x)}</span>`).join('')}</div>` : '');
  }
  function matchCard(g) {
    const inner = cardInner(g), box = boxes[g.id];
    const cls = 'gcard' + (g.state === 'in' ? ' live' : '');
    if (!box) return `<div class="${cls}"><div class="gsum">${inner}</div>` +
      (g.state === 'post' ? `<div class="gmbox"><a class="bxlink" href="https://www.espn.com/nba/game/_/gameId/${esc(g.id)}" target="_blank" rel="noopener"><span data-i18n="boxOn">Box score on ESPN</span> \u2197</a></div>` : '') +
      '</div>';
    const inline = boxCard(box, true).replace(' id="box-' + esc(box.id) + '"', ' data-box-inline="' + esc(box.id) + '"');
    return `<details class="${cls}"><summary class="gsum">${inner}</summary>` +
      `<div class="gmbox"><a class="gback" href="#todaySec">&#8249; <span data-i18n="games">Games</span></a>${gameHead(g)}${inline}</div></details>`;
  }
  function sectionStrip() {
    return '<div class="sstrip">' +
      '<a class="on" href="#todaySec">Games</a>' +
      '<a href="#standSec">Standings</a>' +
      '<a href="#statsSec">Stats</a>' +
      '<a href="#teamsSec">Teams</a>' +
      '<a href="#champSec">Champions</a></div>';
  }
  const hubDays = [0, 1, 2, 3].map(off => {
    const k = keyAt(off);
    return { off, key: k, games: (daysMap[k] || []).slice() };
  });
  function hubStrip() {
    return '<div class="dstrip">' + [-1, 0, 1, 2, 3].map(off => {
      const k = keyAt(off), lab = chipLabel(off, k);
      if (!(daysMap[k] || []).length) return `<span class="dc off">${esc(lab)}</span>`;
      if (off < 0) return `<a class="dc past" href="#d-${k}">${esc(lab)}</a>`;
      return `<a class="dc${off === 0 ? ' on' : ''}" href="#day-${k}">${esc(lab)}</a>`;
    }).join('') + '</div>';
  }
  function dayBlocks() {
    return hubDays.map(d => {
      const isToday = d.off === 0;
      const head = isToday ? '' : `<h2 class="dayh">${esc(fmtDay(d.key))}<span>${d.games.length} ${d.games.length === 1 ? 'game' : 'games'}</span></h2>`;
      const body = d.games.length
        ? `<div class="ggrid">${d.games.map(matchCard).join('')}</div>`
        : '<div class="emptyline">No games on this day.</div>';
      return `<section class="dayblock" id="day-${d.key}">${head}${body}</section>`;
    }).join('');
  }
  function ladderCard(title, sub, rows) {
    if (!rows || !rows.length) return '';
    return `<section class="ladder"><div class="lh"><h3>${esc(title)}</h3><span class="lhs">${esc(sub)}</span></div>` +
      rows.map((p, i) => `<div class="lrow"><span class="lrank">${i + 1}</span>` +
        `<span class="lav${p.id && avatars[p.id] ? ' av-' + esc(p.id) : ''}"></span>` +
        `<span class="lnm"><b><span class="lgimg tl-${esc(p.team)} xs"></span>${plk(p.team, p.name)}</b>` +
        `<i>${tlk(p.team, esc(p.team))} &#183; ${esc(p.gp)} GP</i></span>` +
        `<span class="lval">${esc(p.val)}</span></div>`).join('') + '</section>';
  }
  function laddersHtml() {
    const L = snapshot.ladders || {};
    return ladderCard('Scoring ladder', 'Points per game', (L.points || []).slice(0, 5)) +
      ladderCard('Playmaking ladder', 'Assists per game', (L.assists || []).slice(0, 5));
  }
  function streaksHtml() {
    const all = (st.east || []).concat(st.west || []).filter(e => /^[WL]\d+$/.test(String(e.streak || '')));
    all.sort((x, y) => parseInt(y.streak.slice(1), 10) - parseInt(x.streak.slice(1), 10));
    const rows = all.slice(0, 4);
    if (!rows.length) return '';
    return `<section class="ladder"><div class="lh"><h3>Streaks</h3><span class="lhs">Longest running right now</span></div>` +
      rows.map(e => {
        const w = e.streak[0] === 'W', n = e.streak.slice(1);
        return `<div class="lrow"><span class="glogo lgimg tl-${esc(e.abbr)}"></span>` +
          `<span class="lnm"><b>${esc(full(e.abbr))}</b><i>${esc(w ? 'Won' : 'Lost')} ${esc(n)} in a row</i></span>` +
          `<span class="lval ${w ? 'w' : 'l'}">${esc(e.streak)}</span></div>`;
      }).join('') + '</section>';
  }

  const follTeams = snapshot.following || [];
  function followBlock() {
    let body;
    if (!follTeams.length) {
      /* one line, not an empty card */
      return '<div class="follhint"><span class="fstar">&#9733;</span>' +
        '<span data-i18n="follHint">Follow a team to pin its games</span></div>';
    } else {
      const rows = follTeams.map(ab => {
        const o = byAbbr[ab];
        if (!o) return '';
        const t = teamsById[String(o.e.id)] || {}, nx = t.next;
        return `<div class="frow"><span class="mlogo lgimg tl-${esc(ab)}"></span>` +
          `<span class="fname">${tlk(ab, esc(name(ab)))}</span>` +
          `<span class="fnext">${nx ? esc(fmtShort(nx.date) + ' \u00b7 ' + fmtTime(nx.date) + ' \u00b7 vs ' + name(nx.them.abbr)) : 'No upcoming game'}</span></div>`;
      }).filter(Boolean);
      body = rows.length ? rows.join('') : '<div class="fempty">No upcoming games for your teams.</div>';
    }
    return `<details class="foll" open><summary><span class="fstar">&#9733;</span><span>Following</span>` +
      `<span class="fchev">${CHEV}</span></summary><div class="fbody">${body}</div></details>`;
  }

  function leagueCard(games) {
    if (!games.length) return `<div class="emptyline">No games on ${esc(fmtDay(todayKey))}.</div>`;
    return `<details class="lcard lwrap" open><summary class="lhead">` +
      `<span class="lgname">NBA</span><span class="lgsub">Regular season</span>` +
      `<span class="lright"><span aria-hidden="true">${BELL}</span><span class="chev">${CHEV}</span></span>` +
      `</summary><div class="ggrid">` + games.map(matchCard).join('') + `</div></details>`;
  }

  function railHtml() { return ''; }

  const todayHtml = '<div class="dayview"><div class="hub"><div class="hubmain">' +
    '<div class="htop"><h1>Today</h1><a class="hlink" href="#standSec">Standings &#8250;</a></div>' +
    sectionStrip() + hubStrip() +
    `<p class="dcap">Scores captured ${esc(captured)}. All times Cairo time.</p>` +
    followBlock() + dayBlocks() + laddersHtml() + streaksHtml() +
    '</div>' + railHtml() + '</div></div>';

  /* ---- season list ---- */
  const season = (snapshot.season || []).slice().sort((a, b) => a[0] - b[0]);
  const played = season.filter(g => g[1] === 2).length;
  const cell = ab => `<span class="sgt"><span>${tlk(ab, esc(name(ab)))}</span><span class="lgimg tl-${esc(ab)}"></span></span>`;
  function sgRow(g) {
    const post = g[1] === 2, id = g[6];
    if (!post) {
      return `<div class="sg pre"><span class="sgc mono">${esc(fmtTime(g[0] * 1000))}</span>${cell(g[2])}` +
        `<i class="sep">×</i>${cell(g[3])}` + preview(g) + `</div>`;
    }
    const aS = g[4] == null ? '-' : g[4], hS = g[5] == null ? '-' : g[5];
    const aWin = +g[4] > +g[5];
    const espn = `https://www.espn.com/nba/game/_/gameId/${esc(id)}`;
    return `<div class="sg"><span class="sgc">Final</span>${cell(g[2])}` +
      `<span class="sc ${aWin ? 'w' : 'd'}">${esc(aS)}</span>${cell(g[3])}` +
      `<span class="sc ${aWin ? 'd' : 'w'}">${esc(hS)}</span>` +
      `<div class="sgq">${qText(id)}` +
      `<a class="bx" href="${espn}" target="_blank" rel="noopener"><span data-i18n="bxShort">Box score</span> \u2197</a></div></div>`;
  }

  let seasonHtml = '';
  let curMonth = null, curDay = null, buf = [], monthBuf = [];
  const months = [];
  function flushDay() {
    if (curDay === null) return;
    monthBuf.push(`<div class="dhead" id="d-${curDay}"><span>${esc(fmtDay(curDay))}</span><i>${buf.length === 1 ? '1 game' : buf.length + ' games'}</i></div>` +
      `<div class="slist">${buf.join('')}</div>`);
    buf = [];
  }
  function flushMonth() {
    flushDay();
    if (curMonth === null) return;
    months.push(`<h3 class="sh3" id="m-${curMonth}">${esc(monthLabel(curMonth))}</h3>` + monthBuf.join(''));
    monthBuf = [];
  }
  season.forEach(g => {
    const iso = new Date(g[0] * 1000).toISOString();
    const d = dayKey(iso), m = d.slice(0, 6);
    if (m !== curMonth) { flushMonth(); curMonth = m; curDay = null; }
    if (d !== curDay) { flushDay(); curDay = d; }
    buf.push(sgRow(g));
  });
  flushMonth();
  seasonHtml = months.join('');

  /* ---- standings ---- */
  function standTable(conf, label) {
    const rows = st[conf] || [];
    if (!rows.length) return '';
    const hd = '<div class="hd"><span class="n">#</span><span>Team</span>' +
      '<span class="num">W</span><span class="num">L</span><span class="num">PCT</span><span class="num">GB</span>' +
      '<span class="num" data-i18n="hdStreak">Streak</span></div>';
    const body = rows.map(e => {
      const cls = 'rw' + (e.seed <= 6 ? ' playoff' : (e.seed <= 10 ? ' playin' : ''));
      return `<div class="${cls}"><span class="n">${e.seed}</span>` +
        `<span class="tm"><span class="lgimg tl-${esc(e.abbr)}"></span>` +
        `<a href="#team-${esc(e.abbr)}">${esc(name(e.abbr))}</a></span>` +
        `<span class="num mono">${esc(e.w)}</span><span class="num mono">${esc(e.l)}</span>` +
        `<span class="num pct mono">${esc(String(e.pct).replace(/^\./, '0.'))}</span>` +
        `<span class="num mono">${esc(e.gb)}</span>` +
        `<span class="num mono stk">${esc(e.streak || '-')}</span></div>` +
        (e.seed === 6 && rows.length > 6 ? '<div class="cut"><span data-i18n="poLine">Playoffs</span></div>' : '') +
        (e.seed === 10 && rows.length > 10 ? '<div class="cut pi"><span data-i18n="piLine">Play-in</span></div>' : '');
    }).join('');
    return `<h3 class="sh3" id="conf-${conf}">${esc(label)}</h3><div class="tbl">${hd}${body}</div>`;
  }
  const standHtml = `<div class="legend" style="margin:0 0 10px">` +
    `<span><i style="background:rgba(46,204,113,.7)"></i>Playoff spots</span>` +
    `<span><i style="background:rgba(232,166,44,.7)"></i>Play-in</span></div>` +
    standTable('east', 'Eastern Conference') + standTable('west', 'Western Conference');

  /* ---- team pages ---- */
  function teamCard(conf) {
    return (st[conf] || []).map(e => {
      const t = teamsById[String(e.id)] || {};
      const rec = (e.w != null && e.l != null) ? e.w + '-' + e.l : '–';
      const head = `<div class="tchead"><span class="lgimg tl-${esc(e.abbr)}"></span>` +
        `<div><div class="tcn">${esc(full(e.abbr))}</div>` +
        `<div class="tcm">Record ${esc(rec)} · ${conf === 'east' ? 'Eastern' : 'Western'} #${esc(e.seed)}</div></div>` +
        `<a class="tclose" href="#p-none" aria-label="Close">\u2715</a></div>`;
      const stats = `<div class="stats3">` +
        `<div class="stat"><b class="mono" dir="ltr">${esc(rec)}</b><i>Record</i></div>` +
        `<div class="stat"><b class="mono">#${esc(e.seed)}</b><i>Conf. seed</i></div>` +
        `<div class="stat"><b class="mono">${esc(e.streak || '–')}</b><i>Streak</i></div></div>`;
      let next = '';
      if (t.next) {
        next = `<div class="nx"><span>Next game · ${esc(fmtShort(t.next.date))} ${esc(fmtTime(t.next.date))} · vs ${esc(name(t.next.them.abbr))}</span></div>`;
      }
      let recent;
      if (!t.recent || !t.recent.length) {
        recent = '<div class="empty" style="padding:18px 0">No results yet</div>';
      } else {
        recent = t.recent.map(g => {
          const w = g.result === 'W';
          const us = g.us.score != null ? g.us.score : '-', th = g.them.score != null ? g.them.score : '-';
          return `<div class="rrow"><span class="badge ${w ? 'W' : 'L'}">${w ? 'W' : 'L'}</span>` +
            `<span class="rd">${esc(fmtShort(g.date))}</span>` +
            `<span class="ropp">${esc((g.home ? '' : '@ ') + name(g.them.abbr))}</span>` +
            `<span class="rsc mono">${esc(us + '-' + th)}</span></div>`;
        }).join('');
      }
      const tst = (snapshot.tstats && snapshot.tstats.teams && snapshot.tstats.teams[e.abbr]) || null;
      let tstats = '';
      if (tst && tst.rows && tst.rows.length) {
        const mx = i => tst.rows.reduce((m, r) => (typeof r[i] === 'number' && r[i] > m ? r[i] : m), -1);
        const bp = mx(2), br = mx(3), ba = mx(4), bs = mx(5), bb = mx(6);
        const cell = (v, top) => v == null ? '<td class="z">\u2013</td>' : (top ? '<td><b>' + v.toFixed(1) + '</b></td>' : '<td>' + v.toFixed(1) + '</td>');
        tstats = `<details class="tstats"><summary>Top Stats</summary>` +
          `<div class="snote">${esc(snapshot.tstats.season)} \u00b7 ESPN` +
          (tst.noStats ? ` \u00b7 ${tst.noStats} yet to play` : '') + `</div>` +
          `<table class="stbl"><thead><tr><th class="pn" data-i18n="bPlayer">Player</th><th>GP</th><th>PPG</th><th>RPG</th><th>APG</th><th>SPG</th><th>BPG</th></tr></thead><tbody>` +
          tst.rows.map(r => `<tr><td class="pn"><span class="lgimg tl-${esc(e.abbr)}"></span>${plk(e.abbr, r[0])}</td>` +
            `<td>${r[1]}</td>` + cell(r[2], r[2] === bp) + cell(r[3], r[3] === br) + cell(r[4], r[4] === ba) +
            cell(r[5], r[5] === bs) + cell(r[6], r[6] === bb) +
            `</tr>`).join('') + `</tbody></table></details>`;
      }
      const roster = (snapshot.rosters || {})[e.abbr];
      let squad = '';
      if (roster && roster.players && roster.players.length) {
        squad = `<details class="tstats"><summary>Players</summary><div class="squad">` + roster.players.map(pl =>
          `<div class="rrowp">${av(plId(e.abbr, pl.n), e.abbr, 128)}` +
          `<span class="rpn">${plk(e.abbr, pl.n)}</span>` +
          `<span class="rpp">${esc((pl.p ? pl.p : '') + (pl.j ? ' \u00b7 #' + pl.j : ''))}</span></div>`).join('') +
          `</div></details>`;
      }
      return `<article class="tcard" id="team-${esc(e.abbr)}">${head}<div class="tbody">${stats}${next}${squad}${tstats}` +
        `<details class="tstats"><summary>Recent results</summary>${recent}</details>${chBox(e.abbr)}</div></article>`;
    }).join('');
  }
  const teamsHtml = `<div class="tgrid">${teamCard('east')}${teamCard('west')}</div>`;

  /* ---- assemble ---- */
  return [
    `<section class="sblock" id="todaySec">`,
    todayHtml,
    `</section>`,

    `<section class="sblock" id="seasonSec">`,
    `<h2 class="sh2">Regular season</h2>`,
    `<p class="slead">${season.length} games, ${played} played and ${season.length - played} still to come. ` +
    `Grouped by month and by Cairo calendar day; times are Cairo time. Quarter lines read away-home, ` +
    `and tapping a finished game opens its box score.</p>`,
    `<div class="staticseason">${seasonHtml}</div>`,
    `</section>`,

    `<section class="sblock" id="statsSec">`,
    `<h2 class="sh2">Stats</h2>`,
    `<p class="slead">League leaders per game, qualified players only, from ESPN's season leaders.</p>`,
    `<div class="jumpbar"><a href="#ld-points">Points</a><a href="#ld-rebounds">Rebounds</a>` +
    `<a href="#ld-assists">Assists</a><a href="#ld-steals">Steals</a><a href="#ld-blocks">Blocks</a>` +
    `<a href="#ld-threes">Threes</a></div>`,
    leadersHtml,
    `</section>`,

    `<section class="sblock" id="standSec">`,
    `<h2 class="sh2">Standings</h2>`,
    `<p class="slead">As of the capture above.</p>`,
    standHtml,
    `</section>`,

    `<section class="sblock" id="teamsSec">`,
    `<h2 class="sh2">Teams</h2>`,
    `<p class="slead">Record, conference seed, streak, next game, the last ten results and the full squad.</p>`,
    teamsHtml,
    `</section>`,

    `<section class="sblock" id="champSec">`,
    `<h2 class="sh2">Champions by season</h2>`,
    `<p class="slead">Every NBA champion from the league's first season, from the NBA's own list, cross-checked against the record books.</p>`,
    champHtml,
    `</section>`,

    `<div class="psheets" id="playerPages">` +
    Object.keys(players).map(id => plCard(id, players[id])).join('') +
    `</div>`
  ].join('\n');
}
