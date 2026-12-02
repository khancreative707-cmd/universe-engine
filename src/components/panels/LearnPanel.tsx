import type { Experiment, Learn } from '../../engine/simulation/types';
const CARDS: [keyof Learn, string][] = [['observe', 'What you are observing'], ['law', 'The law at work'], ['variables', 'What the variables do'], ['why', 'Why it happens'], ['world', 'In the real world']];
export function LearnPanel({ exp }: { exp: Experiment }) {
  return <>{CARDS.map(([k, title]) => <section key={k} className={`card learn learn-${k}`}><h3>{title}</h3><p>{exp.learn[k]}</p></section>)}</>;
}
