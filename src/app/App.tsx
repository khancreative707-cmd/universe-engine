import { useEffect, useRef, useState } from 'react';
import { Runner, runner, setRunner } from '../engine/simulation/runner';
import { experiment, labOf } from '../laboratories/registry';
import { useStore } from '../stores/useStore';
import { store } from '../stores/store';
import { TopNav } from '../components/TopNav';
import { Explorer } from '../components/Explorer';
import { Inspector } from '../components/Inspector';
import { Playbar } from '../components/Playbar';
import { Overlay } from '../components/Overlay';
import { Icon } from '../components/Icon';
import { Labs } from '../pages/Labs';
import { Experiments } from '../pages/Experiments';
import { Discoveries } from '../pages/Discoveries';

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null), labels = useRef<HTMLDivElement>(null);
  const page = useStore((s) => s.page), expId = useStore((s) => s.expId), left = useStore((s) => s.leftOpen), right = useStore((s) => s.rightOpen), error = useStore((s) => s.error);
  const [ready, setReady] = useState(false);
  const exp = experiment(expId);
  const catalog = page === 'labs' || page === 'experiments' || page === 'discoveries';

  useEffect(() => {
    try {
      const r = new Runner(canvas.current!, labels.current!);
      setRunner(r); setReady(true);
    } catch (e) {
      console.error(e);
      store.set({ error: e instanceof Error ? e.message : String(e) });
      setReady(true);
    }
    return () => { runner()?.dispose(); setRunner(null); };
  }, []);
  useEffect(() => { document.title = page === 'explore' ? 'Universe Engine' : `${page === 'lab' ? exp.name : page[0].toUpperCase() + page.slice(1)} · Universe Engine`; }, [page, exp.name]);

  return (
    <div className={`app ${left ? 'has-left' : ''} ${right ? 'has-right' : ''}`} data-page={page} data-exp={expId} data-ready={ready}>
      <TopNav />
      <main className="workspace">
        {left && <Explorer />}
        <section className="stage" aria-label="3D view" style={{ ['--tint' as string]: labOf(exp.lab)?.tint ?? '#6fe3ff' }}>
          <canvas ref={canvas} tabIndex={0} aria-label={`Interactive 3D scene: ${exp.name}. Use arrow keys to rotate and plus or minus to zoom.`} />
          <div ref={labels} className="labels" aria-hidden="true" />
          <Overlay exp={exp} />
          {!left && <button type="button" className="panel-tab left" aria-label="Show laboratory explorer" onClick={() => store.set({ leftOpen: true, ...(window.innerWidth < 980 ? { rightOpen: false } : {}) })}><Icon name="panelLeft" /><span>Labs</span></button>}
          {!right && <button type="button" className="panel-tab right" aria-label="Show inspector" onClick={() => store.set({ rightOpen: true, ...(window.innerWidth < 980 ? { leftOpen: false } : {}) })}><span>{exp.id === 'universe' ? 'Inspect' : 'Controls'}</span><Icon name="panelRight" /></button>}
        </section>
        {right && <Inspector exp={exp} />}
        <Playbar exp={exp} />
        {catalog && <div className="page" role="region" aria-label={page}>{page === 'labs' ? <Labs /> : page === 'experiments' ? <Experiments /> : <Discoveries />}</div>}
      </main>
      {!ready && <div className="boot">Preparing the universe…</div>}
      {error && (
        <div className="fatal" role="alert">
          <h2>The 3D view stopped</h2>
          <p>{error}</p>
          <p>Universe Engine needs a browser with WebGL 2. Check that hardware acceleration is on, then reload.</p>
          <button type="button" className="btn primary" onClick={() => window.location.reload()}>Reload</button>
        </div>
      )}
    </div>
  );
}
