import { LABS } from '../laboratories/registry';
import { useStore } from '../stores/useStore';
import { openExperiment } from '../components/intents';
import { Icon } from '../components/Icon';
import { LabGlyph } from './LabGlyph';

export function Labs() {
  const done = useStore((s) => s.discoveries);
  return (
    <div className="page-inner">
      <header className="page-head"><h1>Laboratories</h1><p>Six places to take the universe apart and test how it behaves.</p></header>
      <div className="lab-list">
        {LABS.map((l) => (
          <section key={l.id} className="lab-row" style={{ ['--tint' as string]: l.tint }} aria-labelledby={`lab-${l.id}`}>
            <div className="lab-intro">
              <LabGlyph id={l.id} />
              <h2 id={`lab-${l.id}`}>{l.name}</h2>
              <p>{l.summary}</p>
              <p className="progress">{done.filter((d) => l.experiments.some((e) => d.id === `challenge:${e.id}`)).length} of {l.experiments.length} challenges solved</p>
              <button type="button" className="btn primary" data-lab={l.id} onClick={() => openExperiment(l.experiments[0].id)}>Enter laboratory<Icon name="arrow" size={15} /></button>
            </div>
            <ul>{l.experiments.map((e) => <li key={e.id}><button type="button" onClick={() => openExperiment(e.id)}><strong>{e.name}</strong><span>{e.blurb}</span></button></li>)}</ul>
          </section>
        ))}
      </div>
    </div>
  );
}
