import { useState } from 'react';
import { LABS, experiment } from '../laboratories/registry';
import { useStore } from '../stores/useStore';
import { store } from '../stores/store';
import { openExperiment } from './intents';
import { Icon } from './Icon';

export function Explorer() {
  const current = useStore((s) => s.expId), done = useStore((s) => s.discoveries);
  const lab = experiment(current).lab;
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const isOpen = (id: string) => open[id] ?? (lab === id || (lab === 'universe' && id === 'gravity'));
  return (
    <nav className="explorer" aria-label="Laboratory explorer">
      <div className="panel-head">
        <h2>Lab explorer</h2>
        <button type="button" className="icon-btn" aria-label="Hide laboratory explorer" onClick={() => store.set({ leftOpen: false })}><Icon name="panelLeft" /></button>
      </div>
      <div className="panel-body">
        <button type="button" className="exp-link home" aria-current={current === 'universe' ? 'page' : undefined} onClick={() => openExperiment('universe')}>The Solar System</button>
        {LABS.map((l) => (
          <section key={l.id} className="lab-group" style={{ ['--tint' as string]: l.tint }}>
            <button type="button" className="lab-toggle" data-lab={l.id} aria-expanded={isOpen(l.id)} onClick={() => setOpen({ ...open, [l.id]: !isOpen(l.id) })}>
              <i /><span>{l.short}</span><Icon name="chevron" size={14} />
            </button>
            {isOpen(l.id) && (
              <ul>
                {l.experiments.map((e) => (
                  <li key={e.id}>
                    <button type="button" className="exp-link" data-exp={e.id} aria-current={current === e.id ? 'page' : undefined} onClick={() => openExperiment(e.id)}>
                      <span>{e.name}</span>{done.some((d) => d.id === `challenge:${e.id}`) && <span className="done" title="Challenge completed"><Icon name="check" size={13} /></span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </nav>
  );
}
