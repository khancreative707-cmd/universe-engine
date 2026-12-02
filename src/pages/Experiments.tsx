import { useState } from 'react';
import { LABS } from '../laboratories/registry';
import type { LabId } from '../engine/simulation/types';
import { useStore } from '../stores/useStore';
import { openExperiment } from '../components/intents';
import { Icon } from '../components/Icon';
import { search } from './search';

export function Experiments() {
  const [text, setText] = useState(''), [lab, setLab] = useState<LabId | 'all'>('all');
  const done = useStore((s) => s.discoveries), visited = useStore((s) => s.visited);
  const rows = search(LABS, text, lab);
  return (
    <div className="page-inner">
      <header className="page-head"><h1>Experiments</h1><p>{LABS.reduce((n, l) => n + l.experiments.length, 0)} interactive experiments, each with measurements, equations and a challenge.</p></header>
      <div className="filters">
        <label className="search"><Icon name="search" size={16} /><input type="search" placeholder="Search by name or idea, e.g. “orbit” or “lens”" aria-label="Search experiments" value={text} onChange={(e) => setText(e.target.value)} /></label>
        <div className="chips" role="group" aria-label="Filter by laboratory">
          {[{ id: 'all' as const, short: 'All' }, ...LABS].map((l) => <button key={l.id} type="button" className="chip" aria-pressed={lab === l.id} onClick={() => setLab(l.id)}>{l.short}</button>)}
        </div>
      </div>
      {rows.length === 0 ? <p className="empty">No experiment matches that search. Try a broader word, or choose “All”.</p> : (
        <ul className="exp-table">
          {rows.map(({ lab: l, exp: e }) => (
            <li key={e.id} style={{ ['--tint' as string]: l.tint }}>
              <button type="button" data-open={e.id} onClick={() => openExperiment(e.id)}>
                <span className="lab-tag"><i />{l.short}</span><strong>{e.name}</strong><span className="blurb">{e.blurb}</span>
                <span className="state">{done.some((d) => d.id === `challenge:${e.id}`) ? 'Challenge solved' : visited.includes(e.id) ? 'Visited' : ''}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
