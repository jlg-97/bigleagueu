import { useMemo, useState } from 'react';
import { MAX_SELECTIONS } from '../config.js';
import { conferenceTerms } from '../lib/conferences.js';
import SchoolLink from './SchoolLink.jsx';

// Chips for the chosen schools / conferences, plus a search box that also matches other names
// (typing "Berkeley" finds California, "Buckeyes" Ohio State, "B1G" the Big Ten).
export default function Picker({ selections, colors, schools, conferences, onChange, label, placeholder }) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const full = selections.length >= MAX_SELECTIONS;

  const matches = useMemo(() => {
    const q = text.trim().toLowerCase();
    if (!q) return [];
    const taken = (kind, name) => selections.some((s) => s.kind === kind && s.name === name);
    const scored = [];
    // Score: 0 starts the name or is an exact short name ("osu", "b1g"), 2 inside the name, 3 another name.
    const viaTerm = (terms) => terms.find((t) => t.toLowerCase() === q)
      || terms.find((t) => t.toLowerCase().startsWith(q)) || terms.find((t) => t.toLowerCase().includes(q));
    for (const c of conferences) {
      if (taken('conference', c)) continue;
      const n = c.toLowerCase();
      let score = n.startsWith(q) ? 0 : n.includes(q) ? 2 : null;
      let via = null;
      if (score === null) {
        via = viaTerm(conferenceTerms(c));
        if (via) score = via.toLowerCase() === q ? 0 : 3;
      }
      if (score !== null) scored.push({ kind: 'conference', name: c, via, score });
    }
    schools.forEach((s, i) => {
      if (taken('school', s.name)) return;
      const n = s.name.toLowerCase();
      let score = n.startsWith(q) ? 0 : n.includes(q) ? 2 : null;
      let via = null;
      if (score === null) {
        via = viaTerm(s.terms);
        if (via) score = via.toLowerCase() === q ? 1 : 3;
      }
      // ties broken by how many NFL players the school has produced (list is pre-sorted)
      if (score !== null) scored.push({ kind: 'school', name: s.name, via, score: score + i / 10000 });
    });
    return scored.sort((a, b) => a.score - b.score).slice(0, 8);
  }, [text, schools, conferences, selections]);

  const add = (m) => {
    if (!m || full) return;
    onChange([...selections, { kind: m.kind, name: m.name }]);
    setText('');
    setOpen(false);
    setActive(0);
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, matches.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); add(matches[active]); }
    else if (e.key === 'Escape') setOpen(false);
  };

  return (
    <div className="field grow">
      <label className="lbl" htmlFor="picker">{label || `Schools or conferences (up to ${MAX_SELECTIONS})`}</label>
      <div className="chips">
        {selections.map((s, i) => (
          <span key={s.kind + s.name} className="chip" style={{ background: colors[i] }}>
            {s.kind === 'conference' ? `${s.name} (conf.)` : <SchoolLink name={s.name} />}
            <button type="button" aria-label={`Remove ${s.name}`} onClick={() => onChange(selections.filter((_, j) => j !== i))}>×</button>
          </span>
        ))}
        {!full && (
          <div className="combo">
            <input
              id="picker"
              className="picker-input"
              role="combobox"
              aria-expanded={open && matches.length > 0}
              aria-controls="picker-list"
              aria-activedescendant={open && matches[active] ? `opt-${active}` : undefined}
              autoComplete="off"
              placeholder={placeholder || '+ Add school or conference'}
              value={text}
              onChange={(e) => { setText(e.target.value); setOpen(true); setActive(0); }}
              onFocus={() => setOpen(true)}
              onBlur={() => setTimeout(() => setOpen(false), 150)}
              onKeyDown={onKeyDown}
            />
            {open && matches.length > 0 && (
              <ul id="picker-list" role="listbox" className="combo-list">
                {matches.map((m, i) => (
                  <li
                    key={m.kind + m.name}
                    id={`opt-${i}`}
                    role="option"
                    aria-selected={i === active}
                    className={i === active ? 'on' : ''}
                    onMouseDown={(e) => { e.preventDefault(); add(m); }}
                    onMouseEnter={() => setActive(i)}
                  >
                    <span>{m.name}</span>
                    <span className="combo-note">{m.kind === 'conference' ? (m.via ? `Conference, "${m.via}"` : 'Conference') : m.via ? `also "${m.via}"` : ''}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
