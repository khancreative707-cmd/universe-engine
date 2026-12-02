import type { Experiment } from '../engine/simulation/types';
import { labOf } from '../laboratories/registry';
import { useStore } from '../stores/useStore';
import { openExperiment, goTo } from './intents';
import { Icon } from './Icon';

/** Text laid over the viewport: context, key readouts, scale notes and notifications. */
export function Overlay({ exp }: { exp: Experiment }) {
  const page = useStore((s) => s.page), measures = useStore((s) => s.measures), base = useStore((s) => s.baseMeasures), comparing = useStore((s) => !!s.baseline);
  const selected = useStore((s) => s.selected), toast = useStore((s) => s.toast), right = useStore((s) => s.rightOpen);
  const lab = labOf(exp.lab);
  const hero = page === 'explore' && !selected && !comparing;
  const key = measures.slice(0, right ? 2 : 3);
  return (
    <div className="overlay">
      {!comparing && !hero && exp.id !== 'universe' && (
        <header className="scene-title" key={exp.id}>
          <p>{lab?.name}</p><h1>{exp.name}</h1><span>{exp.blurb}</span>
        </header>
      )}
      {hero && (
        <div className="hero">
          <h1>Explore the universe.<br />Experiment with science.<br /><em>Understand how everything works.</em></h1>
          <div className="hero-actions">
            <button type="button" className="btn primary" data-testid="hero-gravity" onClick={() => openExperiment('orbital-mechanics')}>Enter the gravity lab<Icon name="arrow" size={15} /></button>
            <button type="button" className="btn" onClick={() => goTo('labs')}>All laboratories</button>
          </div>
          <p>Drag to look around. Select a world to inspect it.</p>
        </div>
      )}
      {comparing && (
        <div className="ab" aria-hidden="true">
          <div><b>A</b><span>Baseline</span>{base?.[0] && <em>{base[0].label}: {base[0].value}</em>}</div>
          <div><b>B</b><span>Your changes</span>{measures[0] && <em>{measures[0].label}: {measures[0].value}</em>}</div>
        </div>
      )}
      <div className="bottom">
        {!comparing && exp.id !== 'universe' && key.length > 0 && (
          <dl className="readouts" data-testid="readouts">{key.map((m) => <div key={m.label} className={m.tone ? `tone-${m.tone}` : undefined}><dt>{m.label}</dt><dd>{m.value}</dd></div>)}</dl>
        )}
        {exp.scaleNote && <p className="scale-note">{exp.scaleNote}</p>}
      </div>
      {toast && <div className="toast" role="status"><Icon name="check" size={16} />{toast}</div>}
    </div>
  );
}
