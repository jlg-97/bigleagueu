// Filters live in the URL so a comparison can be shared as a link, e.g.
// #/compare?s=Ohio+State&s=LSU&pos=WR&season=career&games=POST   (conferences use s=conf:SEC)
import { MAX_SELECTIONS } from '../config.js';
import { POSITIONS } from './stats.js';
import { NFL_TEAMS, DIVISIONS } from './nflTeams.js';

// filter key -> short URL name
const KEYS = {
  side: 'side', pos: 'pos', status: 'status', season: 'season', seasonType: 'games', nflConf: 'conf', division: 'div', team: 'team',
  // Position U only
  stat: 'stat', scoring: 'pts', measure: 'by', group: 'rank', limitConf: 'in',
};
// Values left out of links to keep them short (anything missing falls back to these).
const DEFAULT_VALUES = { seasonType: 'REG', stat: 'fantasy', scoring: 'ppr', measure: 'total', group: 'school' };

// Old and alternate names for pages.
const ALIASES = { leaders: 'u', leaderboard: 'u', 'position-u': 'u' };

export function readHash() {
  const [path, qs = ''] = window.location.hash.replace(/^#\/?/, '').split('?');
  return { route: ALIASES[path] || path || 'home', params: new URLSearchParams(qs) };
}

// URL params -> partial filters. Returns null when the URL has no filters.
export function paramsToFilters(params) {
  if ([...params.keys()].length === 0) return null;
  const patch = {
    selections: params.getAll('s').slice(0, MAX_SELECTIONS).map((v) =>
      v.startsWith('conf:') ? { kind: 'conference', name: v.slice(5) } : { kind: 'school', name: v }),
  };
  for (const [key, short] of Object.entries(KEYS)) {
    const v = params.get(short);
    if (v) patch[key] = v;
  }
  if (patch.side && !POSITIONS[patch.side]) delete patch.side;
  // A link like #/u?pos=DL doesn't need to say it's defense.
  if (!patch.side && patch.pos && POSITIONS.D.some((p) => p.v === patch.pos && p.v !== 'ALL')) patch.side = 'D';
  const side = patch.side ?? 'O';
  if (patch.pos && !POSITIONS[side].some((p) => p.v === patch.pos)) patch.pos = 'ALL';
  // A link that picks a side but no position means every position on that side, not the page's default (WR).
  if (patch.side && !patch.pos) patch.pos = 'ALL';
  if (patch.measure && !['total', 'top3', 'avg', 'players'].includes(patch.measure)) delete patch.measure;
  if (patch.scoring && !['ppr', 'half', 'std'].includes(patch.scoring)) delete patch.scoring;
  if (patch.group && !['school', 'conference'].includes(patch.group)) delete patch.group;
  if (patch.nflConf && !['AFC', 'NFC'].includes(patch.nflConf)) delete patch.nflConf;
  if (patch.division && !DIVISIONS.includes(patch.division)) delete patch.division;
  if (patch.team && !NFL_TEAMS.some((t) => t.code === patch.team)) delete patch.team;
  if (patch.status && !['active', 'all'].includes(patch.status)) delete patch.status;
  if (patch.seasonType && !['ALL', 'REG', 'POST'].includes(patch.seasonType)) delete patch.seasonType;
  return patch;
}

// Filters -> query string, leaving out default values to keep links short.
export function filtersToQuery(f) {
  const p = new URLSearchParams();
  for (const s of f.selections) p.append('s', s.kind === 'conference' ? `conf:${s.name}` : s.name);
  for (const [key, short] of Object.entries(KEYS)) {
    const dflt = DEFAULT_VALUES[key] ?? 'ALL';
    if (f[key] != null && f[key] !== dflt) p.set(short, f[key]);
  }
  return p.toString();
}
