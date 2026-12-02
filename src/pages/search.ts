import type { Lab } from '../laboratories/registry';
import type { LabId } from '../engine/simulation/types';
export function search(labs: Lab[], text: string, lab: LabId | 'all') {
  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return labs.filter((l) => lab === 'all' || l.id === lab).flatMap((l) => l.experiments.map((exp) => ({ lab: l, exp }))).filter(({ lab: l, exp }) => {
    const hay = `${exp.name} ${exp.blurb} ${l.name} ${exp.learn.law} ${exp.learn.observe} ${exp.equations.map((e) => e.title).join(' ')}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
