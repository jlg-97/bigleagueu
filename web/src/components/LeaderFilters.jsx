import { useState } from 'react';
import { Segmented, Select } from './Filters.jsx';
import { SEASON_TYPES } from '../lib/stats.js';
import { NFL_TEAMS, DIVISIONS } from '../lib/nflTeams.js';
import {
  LEADER_POSITIONS, LEADER_STATS, STAT_NAMES, MEASURES, MIN_PLAYERS, SCORINGS, PPR_POSITIONS, leaderPos,
} from '../lib/leaders.js';

// Position U controls: position buttons and the PPR toggle up top, everything else under "More stats & filters".
export default function LeaderFilters({ f, set, conferences, seasons, defaultSeason }) {
  const divisions = DIVISIONS.filter((d) => f.nflConf === 'ALL' || d.startsWith(f.nflConf));
  const teams = NFL_TEAMS.filter((t) => (f.nflConf === 'ALL' || t.conference === f.nflConf) && (f.division === 'ALL' || t.division === f.division));
  const limited = f.limitConf && f.limitConf !== 'ALL';
  const [more, setMore] = useState(false);
  const active = [f.stat !== 'fantasy', f.measure !== 'total', f.group !== 'school', f.status !== 'active',
    f.season !== String(defaultSeason), f.seasonType !== 'REG',
    f.nflConf !== 'ALL' || f.division !== 'ALL' || f.team !== 'ALL', f.group === 'school' && limited].filter(Boolean).length;
  const noun = leaderPos(f.pos).noun;

  return (
    <section className="panel filters" aria-label="Position U filters">
      <div className="row">
        <div className="field">
          <span className="lbl">Position</span>
          <div className="pills" role="group" aria-label="Position">
            {LEADER_POSITIONS.map((p) => (
              <button key={p.v} type="button" className={f.pos === p.v ? 'pill on' : 'pill'} aria-pressed={f.pos === p.v}
                title={p.label} onClick={() => set({ pos: p.v })}>
                {p.u}
              </button>
            ))}
          </div>
        </div>
        {PPR_POSITIONS.includes(f.pos) && (
          <Segmented label="Scoring" value={f.scoring} onChange={(scoring) => set({ scoring })}
            options={SCORINGS.map((s) => [s.v, <>{s.short}<span className="pts-word"> points</span></>])} />
        )}
      </div>
      <button type="button" className="more-toggle always" aria-expanded={more} onClick={() => setMore(!more)}>
        {more ? 'Fewer stats & filters' : 'More stats & filters'}{active ? ` (${active} on)` : ''}
      </button>
      {more && (<>
        <div className="row">
          <Segmented label="Rank" value={f.group} options={[['school', 'Schools'], ['conference', 'Conferences']]}
            onChange={(group) => set({ group })} />
          <Select id="lstat" label="Rank by" value={f.stat} onChange={(stat) => set({ stat })}
            options={LEADER_STATS[f.pos].map((s) => [s, STAT_NAMES[s]])} />
          <Select id="lmeasure" label="Count" value={f.measure} onChange={(measure) => set({ measure })}
            options={MEASURES.map((m) => [m.v, m.label])} />
        </div>
        {f.measure !== 'total' && (
          <p className="hint-line">
            {{
              top3: `Top 3 adds up each ${f.group === 'conference' ? 'conference' : 'school'}'s best three ${noun}, so a long list of backups doesn't win it.`,
              avg: `Per player divides the total by the number of ${noun}. ${f.group === 'conference' ? 'Conferences' : 'Schools'} need at least ${MIN_PLAYERS}.`,
              players: `Players counts how many NFL ${noun} each one has.`,
            }[f.measure]}
          </p>
        )}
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
