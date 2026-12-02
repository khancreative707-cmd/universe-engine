import { useEffect, useRef } from 'react';
import type { Experiment } from '../engine/simulation/types';
import { useStore } from '../stores/useStore';
import { store, State } from '../stores/store';
import { LivePanel } from './panels/LivePanel';
import { SciencePanel } from './panels/SciencePanel';
import { LearnPanel } from './panels/LearnPanel';
import { TryPanel } from './panels/TryPanel';
import { Icon } from './Icon';

export function Inspector({ exp }: { exp: Experiment }) {
  const tab = useStore((s) => s.tab), selected = useStore((s) => s.selected), body = useRef<HTMLDivElement>(null);
  const canTry = !!exp.challenge || exp.whatIfs.length > 0;
  const active: State['tab'] = tab === 'try' && !canTry ? 'live' : tab;
  useEffect(() => { body.current?.scrollTo({ top: 0 }); }, [exp.id, active, selected]);
  const tabs: [State['tab'], string][] = [['live', exp.id === 'universe' ? 'Inspect' : 'Lab'], ['science', 'Science'], ['learn', 'Learn'], ...(canTry ? [['try', 'Try'] as [State['tab'], string]] : [])];
  return (
    <aside className="inspector" aria-label="Inspector">
      <div className="panel-head">
        <div role="tablist" aria-label="Inspector sections" className="tabs">
          {tabs.map(([id, label]) => <button key={id} type="button" role="tab" id={`tab-${id}`} aria-selected={active === id} aria-controls="inspector-body" onClick={() => store.set({ tab: id })}>{label}</button>)}
        </div>
        <button type="button" className="icon-btn" aria-label="Hide inspector" onClick={() => store.set({ rightOpen: false })}><Icon name="panelRight" /></button>
      </div>
      <div className="panel-body" id="inspector-body" role="tabpanel" aria-labelledby={`tab-${active}`} ref={body} key={exp.id}>
        {active === 'live' ? <LivePanel exp={exp} /> : active === 'science' ? <SciencePanel exp={exp} /> : active === 'learn' ? <LearnPanel exp={exp} /> : <TryPanel exp={exp} />}
      </div>
    </aside>
  );
}
