// Filters live in the URL so a comparison can be shared as a link, e.g.
// #/compare?s=Ohio+State&s=LSU&pos=WR&season=career&games=POST   (conferences use s=conf:SEC)
import { MAX_SELECTIONS } from '../config.js';
import { POSITIONS } from './stats.js';

// filter key -> short URL name
const KEYS = {
  side: 'side', pos: 'pos', status: 'status', season: 'season', seasonType: 'games', nflConf: 'conf', division: 'div', team: 'team',
  // leaderboard only
  stat: 'stat', measure: 'by', group: 'rank', limitConf: 'in',
};

export function readHash() {
  const [path, qs = ''] = window.location.hash.replace(/^#\/?/, '').split('?');
  return { route: path || 'stats', params: new URLSearchParams(qs) };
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
  const side = patch.side ?? 'O';
  if (patch.pos && !POSITIONS[side].some((p) => p.v === patch.pos)) patch.pos = 'ALL';
  if (patch.measure && !['total', 'avg', 'players'].includes(patch.measure)) delete patch.measure;
  if (patch.group && !['school', 'conference'].includes(patch.group)) delete patch.group;
  if (patch.status && !['active', 'all'].includes(patch.status)) delete patch.status;
  if (patch.seasonType && !['ALL', 'REG', 'POST'].includes(patch.seasonType)) delete patch.seasonType;
  return patch;
}

// Filters -> query string, leaving out default values ("ALL", and regular season for games) to keep links short.
export function filtersToQuery(f) {
  const p = new URLSearchParams();
  for (const s of f.selections) p.append('s', s.kind === 'conference' ? `conf:${s.name}` : s.name);
  for (const [key, short] of Object.entries(KEYS)) {
    const dflt = key === 'seasonType' ? 'REG' : 'ALL';
    if (f[key] != null && f[key] !== dflt) p.set(short, f[key]);
  }
  return p.toString();
}
