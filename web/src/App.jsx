import { useEffect, useMemo, useRef, useState } from 'react';
import Footer from './components/Footer.jsx';
import Header from './components/Header.jsx';
import Filters from './components/Filters.jsx';
import Cards from './components/Cards.jsx';
import PlayerTable from './components/PlayerTable.jsx';
import About from './components/About.jsx';
import { SchoolPages } from './components/SchoolLink.jsx';
import Home from './components/Home.jsx';
import { Terms, Privacy } from './components/Legal.jsx';
import { pageView, filterChanged } from './lib/ping.js';
import LeaderFilters from './components/LeaderFilters.jsx';
import Leaderboard, { Verdict } from './components/Leaderboard.jsx';
import {
  buildLeaderQuery, buildHomeQuery, currentSeasonSql, normalizeLeaders, leaderPos, statName, hasScoring, MIN_PLAYERS,
} from './lib/leaders.js';
import { query } from './lib/db.js';
import { buildQuery, getView, POSITIONS } from './lib/stats.js';
import { allowedTeams } from './lib/nflTeams.js';
import { assignColors, schoolColor, confColor } from './lib/colors.js';
import { readHash, paramsToFilters, filtersToQuery } from './lib/urlState.js';
import { conferenceTerms } from './lib/conferences.js';
import { SITE_NAME } from './config.js';

const readRoute = () => readHash().route;
// Pages that are just text: no filters, no queries.
const DOC_PAGES = ['about', 'terms', 'privacy'];
// Pages without filters in the URL.
const PLAIN_PAGES = ['home', ...DOC_PAGES];
const KNOWN = ['home', 'stats', 'compare', 'u', ...DOC_PAGES];
// "2026 full season", "2026 playoffs", "Career regular season totals"...
const seasonLabel = ({ season, seasonType }) => {
  if (!season) return null;
  const type = { ALL: 'full season', REG: 'regular season', POST: 'playoffs' }[seasonType] || 'full season';
  if (season === 'career') return { ALL: 'Career totals with playoffs', POST: 'Career playoff totals' }[seasonType] || 'Career totals';
  return `${season} ${type}`;
};
const pageOf = (route) => (route === 'compare' || route === 'u' ? route : 'stats');

const DEFAULTS = {
  stats: { selections: [], side: 'O', pos: 'ALL' },
  compare: { selections: [{ kind: 'school', name: 'Ohio State' }, { kind: 'school', name: 'LSU' }], side: 'O', pos: 'WR' },
  u: { selections: [], side: 'O', pos: 'WR', stat: 'fantasy', scoring: 'ppr', measure: 'total', group: 'school', limitConf: 'ALL' },
};
const base = { status: 'active', season: null, seasonType: 'REG', nflConf: 'ALL', division: 'ALL', team: 'ALL' };

export default function App() {
  const [route, setRoute] = useState(readRoute);
  const [meta, setMeta] = useState(null);
  const [lookups, setLookups] = useState(null); // schools, conferences, seasons, colors, current season
  // Default seasons, once known: the latest for Stats and Compare, the current one for Position U.
  const seasonDefaults = useRef(null);
  // Position U filters need a real position and stat; any page without a season gets its default.
  const fix = (page, f) => {
    const g = page === 'u' ? normalizeLeaders(f) : f;
    return g.season || !seasonDefaults.current ? g : { ...g, season: seasonDefaults.current[page] };
  };
  const [filters, setFilters] = useState(() => {
    const init = Object.fromEntries(Object.keys(DEFAULTS).map((k) => [k, { ...base, ...DEFAULTS[k] }]));
    const { route: r, params } = readHash();
    const fromUrl = paramsToFilters(params); // a shared link opens with its filters
    if (fromUrl && !PLAIN_PAGES.includes(r)) init[pageOf(r)] = fix(pageOf(r), { ...init[pageOf(r)], ...fromUrl });
    return init;
  });
  const resolveSelections = useRef(null); // set once the school list loads: fixes up a link's schools and conferences
  const [copied, setCopied] = useState(false);
  const [result, setResult] = useState({ page: null, rows: [], f: null }); // rows tagged with the page and filters that asked for them
  const [homeRows, setHomeRows] = useState(null);
  const [homeSeason, setHomeSeason] = useState(null);
  const [schoolPages, setSchoolPages] = useState({}); // school -> its page (/ohio-state), for schools that have one
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(null);
  const [slow, setSlow] = useState(false); // first load taking long: offer a reload

  // Count each page opened (see lib/ping.js: no cookies, no IDs).
  useEffect(() => {
    pageView(KNOWN.includes(route) ? route : 'stats');
  }, [route]);

  useEffect(() => {
    const onHash = () => {
      const { route: r, params } = readHash();
      setRoute(r);
      window.scrollTo(0, 0);
      const fromUrl = paramsToFilters(params);
      // Once the school list is loaded, a link opened in a running tab gets the same clean-up as a fresh visit.
      if (fromUrl && resolveSelections.current) fromUrl.selections = resolveSelections.current(fromUrl.selections);
      if (fromUrl && !PLAIN_PAGES.includes(r)) {
        setFilters((all) => {
          const cur = all[pageOf(r)];
          return filtersToQuery({ ...cur, ...fromUrl }) === filtersToQuery(cur)
            ? all
            : { ...all, [pageOf(r)]: fix(pageOf(r), { ...base, ...DEFAULTS[pageOf(r)], ...fromUrl }) };
        });
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // First load: start the in-browser database and read the lookup lists.
  useEffect(() => {
    const slowTimer = setTimeout(() => setSlow(true), 20000);
    const metaReady = fetch('data/meta.json', { cache: 'no-cache' }).then((r) => r.json())
      .then((m) => { setMeta(m); return m; }).catch(() => null);
    // The home cards, saved at deploy time (data/home.json), so they show before the database is ready.
    const snapshot = fetch('data/home.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j?.rows?.length) return null;
        setHomeRows(j.rows);
        setHomeSeason(j.season);
        setSchoolPages(j.pages ?? {});
        return j;
      }).catch(() => null);
    (async () => {
      try {
        const schoolRows = await query('select school, conference, color, alt_color, search_terms from dim_schools order by nfl_players desc');
        const seasonRows = await query('select distinct season::INTEGER as season from fct_player_season order by 1 desc');
        const [{ season: currentSeason }] = await query(currentSeasonSql);
        const seasons = seasonRows.map((r) => r.season);
        seasonDefaults.current = { stats: String(seasons[0]), compare: String(seasons[0]), u: String(currentSeason) };
        setLookups({
          schools: schoolRows.map((r) => ({ name: r.school, terms: r.search_terms ? r.search_terms.split('|') : [] })),
          conferences: [...new Set(schoolRows.map((r) => r.conference))].filter((c) => c && c !== 'Other').sort(),
          schoolColors: Object.fromEntries(schoolRows.map((r) => [r.school, r])),
          seasons,
          currentSeason,
        });
        // Fill in default seasons, and drop shared-link selections that don't exist.
        const schoolSet = new Set(schoolRows.map((r) => r.school));
        const confSet = new Set(schoolRows.map((r) => r.conference));
        // A hand-edited link like ?s=SEC names a conference without the conf: prefix: treat it as the conference.
        const confByName = new Map();
        for (const c of confSet) {
          if (!c || c === 'Other') continue;
          for (const t of [c, ...conferenceTerms(c)]) confByName.set(t.toLowerCase(), c);
        }
        const asKnown = (x) => {
          if (x.kind === 'conference') return confSet.has(x.name) ? x : null;
          if (schoolSet.has(x.name)) return x;
          const conf = confByName.get(x.name.toLowerCase());
          return conf ? { kind: 'conference', name: conf } : null;
        };
        const valid = (sel) => sel.map(asKnown).filter(Boolean)
          .filter((x, i, all) => all.findIndex((y) => y.kind === x.kind && y.name === x.name) === i);
        resolveSelections.current = valid;
        const okSeason = (k, v) => (v === 'career' || seasons.includes(Number(v)) ? v : seasonDefaults.current[k]);
        const confs = new Set([...confSet].filter((c) => c && c !== 'Other'));
        setFilters((all) => Object.fromEntries(Object.entries(all).map(([k, v]) => [k, {
          ...v,
          selections: valid(v.selections),
          season: okSeason(k, v.season),
          ...(k === 'u' && v.limitConf !== 'ALL' && !confs.has(v.limitConf) ? { limitConf: 'ALL' } : {}),
        }])));
        // Without a saved copy that matches today's data, work the cards out here instead.
        const [saved, m] = await Promise.all([snapshot, metaReady]);
        if (!saved || (m && saved.data_as_of !== m.data_as_of)) {
          query(buildHomeQuery(String(currentSeason)))
            .then((r) => { setHomeRows(r); setHomeSeason(currentSeason); })
            .catch((e) => { console.error(e); if (!saved) setHomeRows([]); });
        }
      } catch (e) {
        console.error(e);
        setError("Couldn't load the stats. Check your connection and try again.");
      } finally {
        clearTimeout(slowTimer);
        setSlow(false);
      }
    })();
    return () => clearTimeout(slowTimer);
  }, []);

  const page = pageOf(route);
  const f = filters[page];
  const set = (patch) => {
    filterChanged(Object.keys(patch));
    setFilters((all) => ({ ...all, [page]: fix(page, { ...all[page], ...patch }) }));
  };
  const rows = result.page === page ? result.rows : [];
  // Results are drawn with the filters they were made for, so while a new search runs the old rows never
  // appear under the new labels ("Ohio State is RBU" with receiver numbers).
  const shownF = result.page === page && result.f ? result.f : f;
  const view = getView(shownF.side, shownF.pos);
  const colors = useMemo(() => (lookups ? assignColors(f.selections, lookups.schoolColors) : []), [f.selections, lookups]);
  const shownColors = useMemo(() => (lookups ? assignColors(shownF.selections, lookups.schoolColors) : []), [shownF.selections, lookups]);

  // Re-run the query whenever a filter changes.
  useEffect(() => {
    if (!lookups || !f.season || PLAIN_PAGES.includes(route)) { setBusy(!lookups); return; }
    if (page === 'compare' && f.selections.length === 0) { setResult({ page, rows: [], f }); setBusy(false); return; }
    let stale = false;
    setBusy(true);
    const build = page === 'u' ? buildLeaderQuery : buildQuery;
    query(build({ ...f, teams: allowedTeams(f) }))
      .then((r) => { if (!stale) { setResult({ page, rows: r, f }); setError(null); } })
      .catch((e) => { console.error(e); if (!stale) setError("Couldn't run that search. Try again, or change a filter."); })
      .finally(() => !stale && setBusy(false));
    return () => { stale = true; };
  }, [f, lookups, route, page]);

  // Keep the URL in step with the filters (without adding browser history entries).
  useEffect(() => {
    if (PLAIN_PAGES.includes(route) || !f.season) return;
    const qs = filtersToQuery(f);
    const target = `#/${page}${qs ? `?${qs}` : ''}`;
    if (window.location.hash !== target) window.history.replaceState(null, '', target);
  }, [f, route, page]);

  const posLabel = POSITIONS[f.side].find((p) => p.v === f.pos)?.label;
  const nflScope = f.team !== 'ALL' ? `On the ${f.team}` : f.division !== 'ALL' ? `${f.division} teams` : f.nflConf !== 'ALL' ? `${f.nflConf} teams` : null;
  const uPos = page === 'u' ? leaderPos(f.pos) : null;
  const uUnit = page === 'u' && (hasScoring(f) ? statName(f) : statName(f).toLowerCase());
  const leaderSubtitle = page === 'u' && [
    f.stat === 'players'
      ? `Ranked by number of ${uPos.noun}`
      : {
        top3: `Ranked by ${uUnit} from each ${f.group === 'conference' ? 'conference' : 'school'}'s top 3`,
        avg: `Ranked by ${uUnit} per player (min. ${MIN_PLAYERS})`,
      }[f.measure] || `Ranked by ${uUnit}`,
    f.status === 'active' ? 'Active players' : 'All-time',
    seasonLabel(f),
    f.group === 'school' && f.limitConf !== 'ALL' ? `${f.limitConf} schools only` : null,
    nflScope,
  ].filter(Boolean).join(' · ');
  const subtitle = leaderSubtitle || [
    f.side === 'O' ? 'Offense' : 'Defense',
    posLabel,
    f.status === 'active' ? 'Active players' : 'All-time',
    seasonLabel(f),
  ].filter(Boolean).join(' · ');
  const title =
    page === 'u'
      ? f.group === 'conference' ? `Which conference is ${uPos.u}?` : `Who is ${uPos.u}?`
      : page === 'compare'
      ? f.selections.map((s) => s.name).join(' vs ') || 'Pick schools or conferences to compare'
      : f.selections.map((s) => s.name).join(', ') || 'NFL players, by college';
  useEffect(() => {
    document.title = DOC_PAGES.includes(route)
      ? `${{ about: 'About', terms: 'Terms of Use', privacy: 'Privacy Policy' }[route]} | ${SITE_NAME}`
      : route !== 'home' && (page === 'u' || f.selections.length) ? `${title} | ${SITE_NAME}` : `${SITE_NAME}: College Football Alumni in the NFL`;
  }, [title, route, page, f.selections.length]);

  const share = async () => {
    const url = window.location.href;
    // e.g. "Ohio State is WRU: Ranked by total PPR points · Active players · 2026 regular season"
    const headline = page === 'u' && rows.length ? `${rows[0].name} is ${uPos.u}` : title;
    try {
      if (navigator.share) await navigator.share({ title: document.title, text: `${headline}: ${subtitle}`, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch { /* user closed the share sheet */ }
  };

  // Ranking row -> open that school or conference in Compare with the same filters.
  const pickLeader = (name) => {
    setFilters((all) => ({
      ...all,
      compare: {
        ...all.compare,
        selections: [{ kind: f.group === 'conference' ? 'conference' : 'school', name }],
        side: f.side, pos: f.pos, status: f.status, season: f.season, seasonType: f.seasonType,
        nflConf: f.nflConf, division: f.division, team: f.team,
      },
    }));
    window.location.hash = '#/compare';
  };
  // Home search -> Stats for that school.
  const pickSchool = (sel) => {
    setFilters((all) => ({ ...all, stats: { ...all.stats, selections: [sel] } }));
    window.location.hash = '#/stats';
  };
  const leaderColor = (r, i) => (shownF.group === 'conference' ? confColor(i) : schoolColor(lookups?.schoolColors[r.name]));
  const defaultSort = view.cols.includes(view.cards[0]) ? view.cards[0] : 'games';

  const gamesNote = f.seasonType !== 'REG' && (f.season === 'career' || Number(f.season) < 1999) && (
    <p className="games-note">Playoff stats before 1999 aren't included.</p>
  );
  const loadProblems = (
    <>
      {error && (
        <p className="error">
          {error}{' '}
          <button type="button" className="retry" onClick={() => window.location.reload()}>Try again</button>
        </p>
      )}
      {!error && !lookups && slow && (
        <p className="status-slow">
          Still loading. The first visit downloads the stats engine (about 6 MB), which can take a while on a slow
          connection.{' '}
          <button type="button" className="retry" onClick={() => window.location.reload()}>Reload</button>
        </p>
      )}
    </>
  );

  return (
    <SchoolPages.Provider value={schoolPages}>
      <Header route={route} meta={meta} />
      <main className="wrap main">
        {DOC_PAGES.includes(route) ? (
          { about: <About />, terms: <Terms />, privacy: <Privacy /> }[route]
        ) : route === 'home' ? (
          <>
            {loadProblems}
            <Home rows={homeRows} season={homeSeason} lookups={lookups} onPickSchool={pickSchool} />
          </>
        ) : (
          <>
            <div className="page-head">
              <div>
                <span className="lbl">{{ compare: 'Compare', u: 'Position U' }[page] || 'Stats'}</span>
                <h1>{title}</h1>
                <p className="sub">{subtitle}</p>
              </div>
              <div className="head-actions">
                {busy && <span className="status">{lookups ? 'Updating…' : 'Loading stats…'}</span>}
                {lookups && (
                  <button type="button" className="share" onClick={share} data-track="share">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7" /><path d="M16 6l-4-4-4 4" /><path d="M12 2v14" />
                    </svg>
                    {copied ? 'Link copied' : 'Share'}
                  </button>
                )}
              </div>
            </div>
            {loadProblems}
            {lookups && page === 'u' && (
              <LeaderFilters f={f} set={set} conferences={lookups.conferences} seasons={lookups.seasons}
                defaultSeason={lookups.currentSeason} />
            )}
            {lookups && page === 'u' && gamesNote}
            {lookups && page === 'u' && result.page === 'u' && <Verdict rows={rows} f={shownF} colorFor={leaderColor} />}
            {lookups && page === 'u' && result.page === 'u' && (
              <Leaderboard rows={rows} f={shownF} colorFor={leaderColor} onPick={pickLeader} set={set} />
            )}
            {lookups && page !== 'u' && (
              <Filters f={f} set={set} colors={colors} schools={lookups.schools} conferences={lookups.conferences} seasons={lookups.seasons} />
            )}
            {lookups && page !== 'u' && gamesNote}
            {page === 'compare' && f.selections.length > 0 && rows.length > 0 && (
              <Cards rows={rows} selections={shownF.selections} colors={shownColors} view={view} status={shownF.status} />
            )}
            {(page === 'stats' || (page === 'compare' && f.selections.length > 0)) && lookups && (
              <PlayerTable rows={rows} view={view} colors={shownColors} defaultSort={defaultSort}
                coversPre1999={shownF.season === 'career' || Number(shownF.season) < 1999}
                loading={busy && result.f !== f} filters={shownF}
                emptyText={f.seasonType === 'POST' && Number(f.season) < 1999
                  ? 'Playoff stats before 1999 aren\'t included. Try Regular season.'
                  : f.seasonType === 'POST' && f.season === String(lookups.seasons[0])
                    ? `No ${f.season} playoff games yet. Try ${lookups.seasons[1]} or Career.`
                    : undefined} />
            )}
          </>
        )}
        <footer className="foot">
          <span>Data from nflverse, CollegeFootballData and Wikipedia. Schools are grouped by current conference and each player's last college.</span>
          <a href="#/about">How this works</a>
        </footer>
      </main>
      <Footer meta={meta} />
    </SchoolPages.Provider>
  );
}
