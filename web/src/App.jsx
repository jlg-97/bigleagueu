import { useEffect, useMemo, useState } from 'react';
import Footer from './components/Footer.jsx';
import Header from './components/Header.jsx';
import Filters from './components/Filters.jsx';
import Cards from './components/Cards.jsx';
import PlayerTable from './components/PlayerTable.jsx';
import About from './components/About.jsx';
import { Terms, Privacy } from './components/Legal.jsx';
import { pageView, filterChanged } from './lib/ping.js';
import LeaderFilters from './components/LeaderFilters.jsx';
import Leaderboard from './components/Leaderboard.jsx';
import { buildLeaderQuery, normalizeLeaders, leaderPos, STAT_NAMES, MIN_PLAYERS } from './lib/leaders.js';
import { query } from './lib/db.js';
import { buildQuery, getView, POSITIONS } from './lib/stats.js';
import { allowedTeams } from './lib/nflTeams.js';
import { assignColors, schoolColor, confColor } from './lib/colors.js';
import { readHash, paramsToFilters, filtersToQuery } from './lib/urlState.js';
import { SITE_NAME } from './config.js';

const readRoute = () => readHash().route;
// Pages that are just text: no filters, no queries.
const DOC_PAGES = ['about', 'terms', 'privacy'];
// "2026 full season", "2026 playoffs", "Career regular season totals"...
const seasonLabel = ({ season, seasonType }) => {
  if (!season) return null;
  const type = { ALL: 'full season', REG: 'regular season', POST: 'playoffs' }[seasonType] || 'full season';
  if (season === 'career') return { ALL: 'Career totals with playoffs', POST: 'Career playoff totals' }[seasonType] || 'Career totals';
  return `${season} ${type}`;
};
const pageOf = (route) => (route === 'compare' || route === 'leaders' ? route : 'stats');
// Leaderboard filters always need a real position and a stat that fits it.
const fix = (page, f) => (page === 'leaders' ? normalizeLeaders(f) : f);

const DEFAULTS = {
  stats: { selections: [], side: 'O', pos: 'ALL' },
  compare: { selections: [{ kind: 'school', name: 'Ohio State' }, { kind: 'school', name: 'LSU' }], side: 'O', pos: 'WR' },
  leaders: { selections: [], side: 'O', pos: 'WR', stat: 'receiving_yards', measure: 'total', group: 'school', limitConf: 'ALL' },
};
const base = { status: 'active', season: null, seasonType: 'REG', nflConf: 'ALL', division: 'ALL', team: 'ALL' };

export default function App() {
  const [route, setRoute] = useState(readRoute);
  const [meta, setMeta] = useState(null);
  const [lookups, setLookups] = useState(null); // schools, conferences, seasons, colors
  const [filters, setFilters] = useState(() => {
    const init = Object.fromEntries(Object.keys(DEFAULTS).map((k) => [k, { ...base, ...DEFAULTS[k] }]));
    const { route: r, params } = readHash();
    const fromUrl = paramsToFilters(params); // a shared link opens with its filters
    if (fromUrl && !DOC_PAGES.includes(r)) init[pageOf(r)] = fix(pageOf(r), { ...init[pageOf(r)], ...fromUrl });
    return init;
  });
  const [copied, setCopied] = useState(false);
  const [result, setResult] = useState({ page: null, rows: [] }); // rows tagged with the page that asked for them
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(null);
  const [slow, setSlow] = useState(false); // first load taking long: offer a reload

  // Count each tab opened (see lib/ping.js: no cookies, no IDs).
  useEffect(() => {
    pageView(DOC_PAGES.includes(route) || ['compare', 'leaders'].includes(route) ? route : 'stats');
  }, [route]);

  useEffect(() => {
    const onHash = () => {
      const { route: r, params } = readHash();
      setRoute(r);
      const fromUrl = paramsToFilters(params);
      if (fromUrl && !DOC_PAGES.includes(r)) {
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
    fetch('data/meta.json', { cache: 'no-cache' }).then((r) => r.json()).then(setMeta).catch(() => {});
    (async () => {
      try {
        const schoolRows = await query('select school, conference, color, alt_color, search_terms from dim_schools order by nfl_players desc');
        const seasonRows = await query('select distinct season::INTEGER as season from fct_player_season order by 1 desc');
        const seasons = seasonRows.map((r) => r.season);
        setLookups({
          schools: schoolRows.map((r) => ({ name: r.school, terms: r.search_terms ? r.search_terms.split('|') : [] })),
          conferences: [...new Set(schoolRows.map((r) => r.conference))].filter((c) => c && c !== 'Other').sort(),
          schoolColors: Object.fromEntries(schoolRows.map((r) => [r.school, r])),
          seasons,
        });
        // Fill in the latest season, and drop shared-link selections that don't exist.
        const schoolSet = new Set(schoolRows.map((r) => r.school));
        const confSet = new Set(schoolRows.map((r) => r.conference));
        const valid = (sel) => sel.filter((x) => (x.kind === 'conference' ? confSet.has(x.name) : schoolSet.has(x.name)));
        const okSeason = (v) => (v === 'career' || seasons.includes(Number(v)) ? v : String(seasons[0]));
        const confs = new Set([...confSet].filter((c) => c && c !== 'Other'));
        setFilters((all) => Object.fromEntries(Object.entries(all).map(([k, v]) => [k, {
          ...v,
          selections: valid(v.selections),
          season: okSeason(v.season),
          ...(k === 'leaders' && v.limitConf !== 'ALL' && !confs.has(v.limitConf) ? { limitConf: 'ALL' } : {}),
        }])));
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
  const view = getView(f.side, f.pos);
  const colors = useMemo(() => (lookups ? assignColors(f.selections, lookups.schoolColors) : []), [f.selections, lookups]);

  // Re-run the query whenever a filter changes.
  useEffect(() => {
    if (!lookups || !f.season || DOC_PAGES.includes(route)) return;
    if (page === 'compare' && f.selections.length === 0) { setResult({ page, rows: [] }); return; }
    let stale = false;
    setBusy(true);
    const build = page === 'leaders' ? buildLeaderQuery : buildQuery;
    query(build({ ...f, teams: allowedTeams(f) }))
      .then((r) => { if (!stale) { setResult({ page, rows: r }); setError(null); } })
      .catch((e) => { console.error(e); if (!stale) setError("Couldn't run that search. Try again, or change a filter."); })
      .finally(() => !stale && setBusy(false));
    return () => { stale = true; };
  }, [f, lookups, route, page]);

  // Keep the URL in step with the filters (without adding browser history entries).
  useEffect(() => {
    if (DOC_PAGES.includes(route) || !f.season) return;
    const qs = filtersToQuery(f);
    const target = `#/${page}${qs ? `?${qs}` : ''}`;
    if (window.location.hash !== target) window.history.replaceState(null, '', target);
  }, [f, route, page]);

  const share = async () => {
    const url = window.location.href;
    try {
      // The message says what's being compared, e.g. "Big Ten vs SEC: Offense · Tight ends · Active players".
      if (navigator.share) await navigator.share({ title: document.title, text: `${title}: ${subtitle}`, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch { /* user closed the share sheet */ }
  };

  const posLabel = POSITIONS[f.side].find((p) => p.v === f.pos)?.label;
  const nflScope = f.team !== 'ALL' ? `On the ${f.team}` : f.division !== 'ALL' ? `${f.division} teams` : f.nflConf !== 'ALL' ? `${f.nflConf} teams` : null;
  const leaderSubtitle = page === 'leaders' && [
    f.measure === 'players'
      ? `Ranked by number of ${posLabel.toLowerCase()}`
      : f.measure === 'avg'
        ? `Ranked by ${STAT_NAMES[f.stat].toLowerCase()} per player (min. ${MIN_PLAYERS})`
        : `Ranked by total ${STAT_NAMES[f.stat].toLowerCase()}`,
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
    page === 'leaders'
      ? f.group === 'conference' ? `Which conference is ${leaderPos(f.pos).u}?` : `Who is ${leaderPos(f.pos).u}?`
      : page === 'compare'
      ? f.selections.map((s) => s.name).join(' vs ') || 'Pick schools or conferences to compare'
      : f.selections.map((s) => s.name).join(', ') || 'Every NFL player, by college';
  useEffect(() => {
    document.title = DOC_PAGES.includes(route)
      ? `${{ about: 'About', terms: 'Terms of Use', privacy: 'Privacy Policy' }[route]} | ${SITE_NAME}`
      : page === 'leaders' || f.selections.length ? `${title} | ${SITE_NAME}` : `${SITE_NAME}: College Football Alumni in the NFL`;
  }, [title, route, page, f.selections.length]);

  // Leaderboard row -> open that school or conference in Compare with the same filters.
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
  const leaderColor = (r, i) => (f.group === 'conference' ? confColor(i) : schoolColor(lookups?.schoolColors[r.name]));
  const defaultSort = view.cols.includes(view.cards[0]) ? view.cards[0] : 'games';

  const gamesNote = f.seasonType !== 'REG' && (f.season === 'career' || Number(f.season) < 1999) && (
    <p className="games-note">Playoff stats before 1999 aren't included.</p>
  );

  return (
    <>
      <Header route={route} meta={meta} />
      <main className="wrap main">
        {DOC_PAGES.includes(route) ? (
          { about: <About />, terms: <Terms />, privacy: <Privacy /> }[route]
        ) : (
          <>
            <div className="page-head">
              <div>
                <span className="lbl">{{ compare: 'Compare', leaders: 'Leaderboard' }[page] || 'Stats'}</span>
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
            {lookups && page === 'leaders' && (
              <LeaderFilters f={f} set={set} conferences={lookups.conferences} seasons={lookups.seasons} />
            )}
            {lookups && page === 'leaders' && gamesNote}
            {lookups && page === 'leaders' && result.page === 'leaders' && (
              <Leaderboard rows={rows} f={f} colorFor={leaderColor} onPick={pickLeader} />
            )}
            {lookups && page !== 'leaders' && (
              <Filters f={f} set={set} colors={colors} schools={lookups.schools} conferences={lookups.conferences} seasons={lookups.seasons} />
            )}
            {lookups && page !== 'leaders' && gamesNote}
            {page === 'compare' && f.selections.length > 0 && rows.length > 0 && (
              <Cards rows={rows} selections={f.selections} colors={colors} view={view} status={f.status} />
            )}
            {(page === 'stats' || (page === 'compare' && f.selections.length > 0)) && lookups && (
              <PlayerTable rows={rows} view={view} colors={colors} defaultSort={defaultSort}
                coversPre1999={f.season === 'career' || Number(f.season) < 1999}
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
    </>
  );
}
