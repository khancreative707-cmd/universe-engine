import type { Experiment } from '../../engine/simulation/types';
import { useStore } from '../../stores/useStore';
import { runner } from '../../engine/simulation/runner';
import { BODIES } from '../../data/celestial';
import { Controls } from '../controls/Controls';
import { Chart } from '../Chart';
import { Actions } from '../Actions';
import { Measures } from '../Measures';
import { openExperiment } from '../intents';
import { Icon } from '../Icon';

function Selected() {
  const inspect = useStore((s) => s.inspect), id = useStore((s) => s.selected);
  if (!inspect) return null;
  return (
    <section className="card selected" aria-label={`Selected: ${inspect.title}`}>
      <header className="flex items-start justify-between gap-2">
        <div><h3>{inspect.title}</h3>{inspect.subtitle && <p className="sub">{inspect.subtitle}</p>}</div>
        <span className="flex gap-1">
          <button type="button" className="icon-btn small" aria-label="Focus camera on selection" title="Focus (F)" onClick={() => id && runner()?.focus(id)}><Icon name="view" size={15} /></button>
          <button type="button" className="icon-btn small" aria-label="Clear selection" title="Deselect (Esc)" onClick={() => runner()?.select(null)}><Icon name="close" size={15} /></button>
        </span>
      </header>
      <Measures rows={inspect.rows} />
      {inspect.note && <p className="note">{inspect.note}</p>}
      {inspect.links?.length ? (
        <div className="links"><h4>Experiment with this</h4>{inspect.links.map((l) => <button key={l.label} type="button" className="link-btn" onClick={() => openExperiment(l.exp, l.params)}><span>{l.label}</span><Icon name="arrow" size={15} /></button>)}</div>
      ) : null}
    </section>
  );
}
function BodyList() {
  const selected = useStore((s) => s.selected);
  const pick = (id: string) => { const r = runner(); r?.select(id); r?.focus(id); };
  return (
    <section>
      <h3 className="section-title">Worlds</h3>
      <div className="chips">{BODIES.map((b) => <button key={b.id} type="button" className="chip" aria-pressed={selected === b.id} onClick={() => pick(b.id)}><i style={{ background: `rgb(${b.color.map((c) => Math.round(Math.min(1, Math.pow(c, 0.55)) * 255)).join(',')})` }} />{b.name}</button>)}</div>
      <p className="hint">Select a world here or click it in the scene. “Reference” values are rounded published data. “Derived” values are calculated from them. “Model” values come from the simplified orbit model.</p>
    </section>
  );
}
export function LivePanel({ exp }: { exp: Experiment }) {
  const params = useStore((s) => s.params), measures = useStore((s) => s.measures), chart = useStore((s) => s.chart), comparing = useStore((s) => !!s.baseline);
  return (
    <>
      <Selected />
      {exp.id === 'universe' && <BodyList />}
      <Actions exp={exp} />
      <section>
        <h3 className="section-title">{comparing ? 'Controls · condition B' : exp.id === 'universe' ? 'Display' : 'Controls'}</h3>
        <Controls exp={exp} params={params} />
      </section>
      <section>
        <h3 className="section-title">{comparing ? 'Measurements · condition B' : 'Measurements'}</h3>
        <Measures rows={measures} />
      </section>
      {chart && <section><Chart data={chart} /></section>}
    </>
  );
}
