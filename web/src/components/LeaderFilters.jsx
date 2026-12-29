import { useState } from 'react';
import { Segmented, Select } from './Filters.jsx';
import { SEASON_TYPES } from '../lib/stats.js';
import { NFL_TEAMS, DIVISIONS } from '../lib/nflTeams.js';
import { LEADER_POSITIONS, LEADER_STATS, STAT_NAMES, MEASURES, MIN_PLAYERS } from '../lib/leaders.js';

export default function LeaderFilters({ f, set, conferences, seasons }) {
  const divisions = DIVISIONS.filter((d) => f.nflConf === 'ALL' || d.startsWith(f.nflConf));
  const teams = NFL_TEAMS.filter((t) => (f.nflConf === 'ALL' || t.conference === f.nflConf) && (f.division === 'ALL' || t.division === f.division));
  const limited = f.limitConf && f.limitConf !== 'ALL';
  // Phones show the less-used filters behind a button; desktop always shows them.
  const [more, setMore] = useState(() => typeof window === 'undefined' || window.innerWidth > 640);
  const active = [f.status !== 'active', f.season !== String(seasons[0]), f.seasonType !== 'ALL',
    f.nflConf !== 'ALL' || f.division !== 'ALL' || f.team !== 'ALL', f.group === 'school' && limited].filter(Boolean).length;

  return (
    <section className="panel filters" aria-label="Leaderboard filters">
      <div className="row">
        <Segmented label="Rank" value={f.group} options={[['school', 'Schools'], ['conference', 'Conferences']]}
          onChange={(group) => set({ group })} />
        <Select id="lpos" label="Position" value={f.pos}
          onChange={(pos) => set({ pos, stat: LEADER_STATS[pos][0] })}
          options={LEADER_POSITIONS.map((p) => [p.v, p.label])} />
        <Select id="lstat" label="Stat" value={f.stat} onChange={(stat) => set({ stat })}
          options={LEADER_STATS[f.pos].map((s) => [s, STAT_NAMES[s]])} />
        <Segmented label="Measure" value={f.measure} options={MEASURES.map((m) => [m.v, m.label])}
          onChange={(measure) => set({ measure })} />
      </div>
      {f.measure !== 'total' && (
        <p className="hint-line">
          {f.measure === 'avg'
            ? `Per player divides the total by the number of players. ${f.group === 'conference' ? 'Conferences' : 'Schools'} need at least ${MIN_PLAYERS} players.`
            : 'Players counts how many NFL players each one has at this position.'}
        </p>
      )}
 <button type="button" className="more-toggle" aria-expanded={more} onClick={() => setMore(!more)}>
        {more ? 'Fewer filters' : 'More filters'}{active ? ` (${active} on)` : ''}
      </button>
      {more && (<>
      <div className="row">
        <Segmented label="Players" value={f.status} options={[['active', 'Active'], ['all', 'All-time']]}
          onChange={(status) => set({ status })} />
        <Select id="lseason" label="Season" value={f.season} onChange={(season) => set({ season })}
          options={[['career', 'Career (all seasons)'], ...seasons.map((s) => [String(s), String(s)])]} />
        <Select id="lgames" label="Games" value={f.seasonType} onChange={(seasonType) => set({ seasonType })}
          options={SEASON_TYPES.map((t) => [t.v, t.label])} />
        <Select id="lnflconf" label="NFL conference" value={f.nflConf} onChange={(nflConf) => set({ nflConf, division: 'ALL', team: 'ALL' })}
          options={[['ALL', 'All'], ['AFC', 'AFC'], ['NFC', 'NFC']]} />
        <Select id="ldiv" label="NFL division" value={f.division} onChange={(division) => set({ division, team: 'ALL' })}
          options={[['ALL', 'All'], ...divisions.map((d) => [d, d])]} />
        <Select id="lteam" label="NFL team" value={f.team} onChange={(team) => set({ team })}
          options={[['ALL', 'All'], ...teams.map((t) => [t.code, t.name])]} />
      </div>
      {f.group === 'school' && (
        <div className="row conf-limit">
          <label className="check">
            <input type="checkbox" checked={limited}
              onChange={(e) => set({ limitConf: e.target.checked ? conferences[0] : 'ALL' })} />
            Only schools from one conference
          </label>
          {limited && (
            <select aria-label="College conference" value={f.limitConf} onChange={(e) => set({ limitConf: e.target.value })}>
              {conferences.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          )}
        </div>
      )}
      </>)}
    </section>
  );
}
