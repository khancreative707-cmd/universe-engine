import { useState } from 'react';
import { useStore } from '../stores/useStore';
import { store, State, Page } from '../stores/store';
import { goTo } from './intents';
import { Icon, Logo } from './Icon';

const NAV: [Page, string, string][] = [['explore', 'Explore', 'Explore'], ['labs', 'Laboratories', 'Labs'], ['experiments', 'Experiments', 'Experiments'], ['discoveries', 'Discoveries', 'Discoveries']];
export function TopNav() {
  const page = useStore((s) => s.page), quality = useStore((s) => s.quality), count = useStore((s) => s.discoveries.length);
  const [help, setHelp] = useState(false);
  const active: Page = page === 'lab' ? 'labs' : page;
  return (
    <header className="topnav">
      <button type="button" className="brand" onClick={() => goTo('explore')} aria-label="Universe Engine home"><Logo /><span>Universe<b>Engine</b></span></button>
      <nav aria-label="Main">
        {NAV.map(([id, long, short]) => (
          <button key={id} type="button" data-nav={id} aria-current={active === id ? 'page' : undefined} onClick={() => goTo(id)}>
            <span className="long">{long}</span><span className="short">{short}</span>{id === 'discoveries' && count > 0 && <em>{count}</em>}
          </button>
        ))}
      </nav>
      <div className="tools">
        <label className="quality"><span>Quality</span>
          <select value={quality} aria-label="Rendering quality" onChange={(e) => store.set({ quality: e.target.value as State['quality'] })}><option value="auto">Auto</option><option value="high">High</option><option value="low">Low</option></select>
        </label>
        <button type="button" className="icon-btn" aria-label="Controls help" aria-expanded={help} onClick={() => setHelp(!help)}><Icon name="help" /></button>
        {help && (
          <div className="help" role="dialog" aria-label="Controls help" onKeyDown={(e) => { if (e.key === 'Escape') setHelp(false); }}>
            <h3>Moving around</h3>
            <dl>
              <div><dt>Rotate</dt><dd>Drag · one finger · arrow keys</dd></div>
              <div><dt>Zoom</dt><dd>Scroll · pinch · + and −</dd></div>
              <div><dt>Pan</dt><dd>Right or Shift drag · two fingers · W A S D</dd></div>
              <div><dt>Select</dt><dd>Click or tap an object; drag the ones that move</dd></div>
              <div><dt>Focus</dt><dd>Double-click or F · 0 resets the view</dd></div>
              <div><dt>Time</dt><dd>Space plays · . steps · R resets</dd></div>
            </dl>
            <label className="quality-inline">Rendering quality
              <select value={quality} onChange={(e) => store.set({ quality: e.target.value as State['quality'] })}><option value="auto">Auto</option><option value="high">High</option><option value="low">Low</option></select>
            </label>
            <button type="button" className="btn" onClick={() => setHelp(false)}>Close</button>
          </div>
        )}
      </div>
    </header>
  );
}
