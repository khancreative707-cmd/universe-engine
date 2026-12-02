import type { Experiment } from '../../engine/simulation/types';
import { Tex } from '../Tex';

export function SciencePanel({ exp }: { exp: Experiment }) {
  return (
    <>
      {exp.equations.map((e) => (
        <section key={e.title} className="card equation">
          <h3>{e.title}</h3>
          <Tex tex={e.tex} block />
          <table><caption className="sr-only">Variables in {e.title}</caption><tbody>
            {e.vars.map(([sym, meaning, unit]) => <tr key={sym}><th scope="row"><Tex tex={sym} /></th><td>{meaning}</td><td className="unit">{unit}</td></tr>)}
          </tbody></table>
        </section>
      ))}
      <section>
        <h3 className="section-title">Assumptions and limits</h3>
        <ul className="bullets">{exp.assumptions.map((a) => <li key={a}>{a}</li>)}</ul>
      </section>
      {exp.scaleNote && <section><h3 className="section-title">About the picture</h3><p className="note">{exp.scaleNote}</p></section>}
    </>
  );
}
