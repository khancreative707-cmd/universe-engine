import type { Experiment } from '../../engine/simulation/types';
import { runner } from '../../engine/simulation/runner';
import { useStore } from '../../stores/useStore';
import { change, compareWith } from '../intents';
import { differences } from '../params';
import { Icon } from '../Icon';

function Comparison({ exp }: { exp: Experiment }) {
  const baseline = useStore((s) => s.baseline), params = useStore((s) => s.params), a = useStore((s) => s.baseMeasures), b = useStore((s) => s.measures), note = useStore((s) => s.compareNote);
  if (!baseline) {
    return (
      <section>
        <h3 className="section-title">Compare two conditions</h3>
        <p className="hint">Freeze the current setup as A, then change any control to build B. Both run side by side from the start.</p>
        <button type="button" className="btn primary" data-testid="compare-start" onClick={() => runner()?.compare()}><Icon name="compare" size={15} />Start comparison</button>
      </section>
    );
  }
  const diffs = differences(exp, baseline, params);
  const rows = b.map((m, i) => ({ label: m.label, a: a?.find((x) => x.label === m.label) ?? a?.[i], b: m }));
  return (
    <section aria-label="Comparison">
      <h3 className="section-title">Comparing A and B</h3>
      {note && <p className="note">{note}</p>}
      {diffs.length ? (
        <table className="compare"><thead><tr><th>Changed</th><th>A</th><th>B</th></tr></thead><tbody>
          {diffs.map((d) => <tr key={d.label} className="diff"><th scope="row">{d.label}</th><td>{d.a}</td><td>{d.b}</td></tr>)}
        </tbody></table>
      ) : <p className="hint">A and B are identical. Change a control to see a difference.</p>}
      <table className="compare"><thead><tr><th>Measurement</th><th>A</th><th>B</th></tr></thead><tbody>
        {rows.map((r, i) => <tr key={r.label + i} className={r.a && r.a.value !== r.b.value ? 'diff' : undefined}><th scope="row">{r.label}</th><td>{r.a?.value ?? '—'}</td><td>{r.b.value}</td></tr>)}
      </tbody></table>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn" onClick={() => runner()?.reset()}><Icon name="reset" size={14} />Restart both</button>
        <button type="button" className="btn" data-testid="compare-end" onClick={() => runner()?.endCompare()}><Icon name="close" size={14} />End comparison</button>
      </div>
    </section>
  );
}
export function TryPanel({ exp }: { exp: Experiment }) {
  const params = useStore((s) => s.params), challenge = useStore((s) => s.challenge), done = useStore((s) => s.discoveries.some((d) => d.id === `challenge:${exp.id}`));
  return (
    <>
      {exp.challenge && (
        <section className={`card challenge ${challenge?.pass ? 'passed' : ''}`}>
          <p className="eyebrow">Challenge{done ? ' · completed' : ''}</p>
          <h3>{exp.challenge.title}</h3>
          <p>{exp.challenge.prompt}</p>
          <p className="status" role="status" data-testid="challenge-status">{challenge?.pass ? <><Icon name="check" size={15} />Solved. </> : null}{challenge?.status}</p>
        </section>
      )}
      {exp.whatIfs.length > 0 && (
        <section>
          <h3 className="section-title">What if…</h3>
          <ul className="whatifs">
            {exp.whatIfs.map((w) => (
              <li key={w.label}>
                <div><strong>{w.label}</strong><span>{w.note}</span></div>
                <div className="flex gap-2">
                  <button type="button" className="btn small" data-whatif="apply" onClick={() => change(w.apply(params))}>Apply</button>
                  <button type="button" className="btn small" data-whatif="compare" onClick={() => compareWith(w.apply(params), w.label)}>Compare</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Comparison exp={exp} />
    </>
  );
}
