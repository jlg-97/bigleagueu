import { STATS, fmt } from '../lib/stats.js';
import SchoolLink from './SchoolLink.jsx';

const EXTRA = { pro_bowls: { card: 'Pro Bowls (career)' } };

// Head-to-head totals for each selection.
export default function Cards({ rows, selections, colors, view, status }) {
  const groups = selections.map((_, i) => rows.filter((r) => r.sel_idx === i));
  // Blank (not 0) when nobody has the stat, e.g. tackles before 1994.
  const sum = (g, k) => (g.length && g.every((r) => r[k] == null) ? null : g.reduce((t, r) => t + (r[k] ?? 0), 0));

  const cards = [
    { label: `${status === 'active' ? 'Active' : 'Total'} players`, values: groups.map((g) => g.length) },
    ...view.cards.map((k) => ({
      label: (STATS[k] || EXTRA[k]).card,
      decimals: STATS[k]?.decimals ?? 0,
      values: groups.map((g) => sum(g, k)),
    })),
  ];
  if (view.milestone) cards.push({ label: `${view.milestone.label} seasons`, values: groups.map((g) => sum(g, 'milestones')) });

  return (
    <section className="cards" aria-label="Head to head">
      {cards.map((c) => {
        const known = c.values.filter((v) => v != null);
        const max = Math.max(...known);
        const leaders = c.values.map((v, i) => (v === max ? i : -1)).filter((i) => i >= 0);
        const tie = leaders.length !== 1 || selections.length < 2 || known.length < c.values.length;
        return (
          <div className="card" key={c.label}>
            <span className="lbl">{c.label}</span>
            {selections.map((s, i) => (
              <div className="card-line" key={s.kind + s.name}>
                <span className="card-name" style={{ color: colors[i] }}>{s.kind === 'school' ? <SchoolLink name={s.name} /> : s.name}</span>
                <span className={!tie && leaders[0] !== i ? 'num muted' : 'num'}>{fmt(c.values[i], c.decimals)}</span>
              </div>
            ))}
            {selections.length > 1 && known.length === c.values.length && (
              <span className="edge" style={{ color: tie ? '#4b5260' : colors[leaders[0]] }}>
                Edge: {tie ? 'Even' : selections[leaders[0]].name}
              </span>
            )}
          </div>
        );
      })}
    </section>
  );
}
