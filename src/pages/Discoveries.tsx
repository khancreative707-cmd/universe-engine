import { useState } from 'react';
import { ALL, LABS } from '../laboratories/registry';
import { useStore } from '../stores/useStore';
import { store } from '../stores/store';
import { openExperiment } from '../components/intents';
import { Icon } from '../components/Icon';

export function Discoveries() {
  const done = useStore((s) => s.discoveries), visited = useStore((s) => s.visited);
  const [confirm, setConfirm] = useState(false);
  const labs = ALL.filter((e) => e.lab !== 'universe');
  const solved = labs.filter((e) => done.some((d) => d.id === `challenge:${e.id}`));
  const seen = labs.filter((e) => visited.includes(e.id)).length;
  return (
    <div className="page-inner">
      <header className="page-head"><h1>Discoveries</h1><p>Challenges you have solved by changing real simulation parameters. Progress is kept in this browser.</p></header>
      <div className="stats">
        <div><strong data-testid="solved-count">{solved.length}</strong><span>of {labs.length} challenges solved</span></div>
        <div><strong>{seen}</strong><span>of {labs.length} experiments visited</span></div>
      </div>
      {LABS.map((l) => (
        <section key={l.id} className="discovery-group" style={{ ['--tint' as string]: l.tint }}>
          <h2><i />{l.name}</h2>
          <ul>
            {l.experiments.filter((e) => e.challenge).map((e) => {
              const d = done.find((x) => x.id === `challenge:${e.id}`);
              return (
                <li key={e.id} className={d ? 'solved' : undefined}>
                  <button type="button" onClick={() => { openExperiment(e.id); store.set({ tab: 'try', rightOpen: true }); }}>
                    <span className="mark">{d ? <Icon name="check" size={14} /> : null}</span>
                    <span><strong>{e.challenge!.title}</strong><small>{e.name} · {e.challenge!.prompt}</small></span>
                    <time>{d ? new Date(d.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Open'}</time>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {(done.length > 0 || seen > 0) && (
        confirm
          ? <p className="reset-row">Erase all saved progress? <button type="button" className="btn" onClick={() => { store.set({ discoveries: [], visited: [] }); setConfirm(false); }}>Erase</button> <button type="button" className="btn" onClick={() => setConfirm(false)}>Keep</button></p>
          : <p className="reset-row"><button type="button" className="btn" onClick={() => setConfirm(true)}>Clear progress</button></p>
      )}
    </div>
  );
}
