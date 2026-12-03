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

const BOOT_CSS = `.boot-orb{width:34px;height:34px;border-radius:50%;border:2px solid rgba(120,160,255,.18);border-top-color:var(--cyan);animation:boot-spin 1s linear infinite}
.boot-orb.sm{width:14px;height:14px}
.enhancing{position:fixed;top:66px;left:50%;transform:translateX(-50%);z-index:25;display:flex;align-items:center;gap:10px;padding:7px 14px;border-radius:999px;font-size:12.5px;color:var(--muted);background:rgba(10,14,30,.78);border:1px solid rgba(140,170,255,.18);backdrop-filter:blur(10px);pointer-events:none}
@keyframes boot-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.boot-orb{animation-duration:3s}}`;

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null), labels = useRef<HTMLDivElement>(null);
  const page = useStore((s) => s.page), expId = useStore((s) => s.expId), left = useStore((s) => s.leftOpen), right = useStore((s) => s.rightOpen), error = useStore((s) => s.error), booted = useStore((s) => s.booted), enhancing = useStore((s) => s.enhancing);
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
      <style>{BOOT_CSS}</style>
      {booted && enhancing && !error && <div className="enhancing" role="status"><span className="boot-orb sm" aria-hidden="true" />Building detailed graphics…</div>}
      {(!ready || (!booted && !error)) && <div className="boot" role="status"><span className="boot-orb" aria-hidden="true" />Preparing the universe…</div>}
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
