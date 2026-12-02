/** Pure helpers for parameter editing (unit tested). */
import type { Experiment, ParamSpec, Params } from '../engine/simulation/types';
import { clamp } from '../engine/math/vec';

/** Decimal places implied by a step size. */
export const decimals = (step = 0.01) => Math.min(10, Math.max(0, Math.ceil(-Math.log10(step) - 1e-9)));
export function tidy(v: number, spec: { min?: number; max?: number; step?: number; log?: boolean }) {
  const min = spec.min ?? -Infinity, max = spec.max ?? Infinity;
  let out = clamp(v, min, max);
  if (spec.log) out = +out.toPrecision(4);
  if (spec.step) out = +(Math.round(out / spec.step) * spec.step).toFixed(decimals(spec.step));
  return clamp(out, min, max);
}
export const display = (v: number) => (Number.isFinite(v) ? String(+v.toPrecision(7)) : '');
const LOG_STEPS = 1000;
export const toSlider = (v: number, min: number, max: number) => Math.round((Math.log(clamp(v, min, max) / min) / Math.log(max / min)) * LOG_STEPS);
export const fromSlider = (t: number, min: number, max: number) => min * Math.pow(max / min, t / LOG_STEPS);
export const SLIDER_STEPS = LOG_STEPS;
/** When a value set by a preset is edited by hand, move that preset to "custom". */
export function syncPresets(exp: Experiment, current: Params, patch: Params): Params {
  const out = { ...patch };
  for (const spec of exp.params) {
    if (spec.type !== 'select' || !spec.expand || spec.key in patch || !spec.options?.some((o) => o.value === 'custom')) continue;
    const implied = spec.expand(current[spec.key]);
    if (Object.keys(implied).some((k) => k in patch && patch[k] !== implied[k])) out[spec.key] = 'custom';
  }
  return out;
}
export const selectPatch = (spec: ParamSpec, value: string): Params => ({ [spec.key]: value, ...(spec.expand?.(value) ?? {}) });
/** Human-readable list of the parameters that differ between two conditions. */
export function differences(exp: Experiment, a: Params, b: Params) {
  const out: { label: string; a: string; b: string }[] = [];
  const show = (spec: ParamSpec, v: any) =>
    spec.type === 'toggle' ? (v ? 'On' : 'Off') : spec.type === 'select' ? spec.options?.find((o) => o.value === v)?.label ?? String(v) : `${display(v)}${spec.unit ? ' ' + spec.unit : ''}`;
  for (const spec of exp.params) {
    if (JSON.stringify(a[spec.key]) === JSON.stringify(b[spec.key])) continue;
    if (spec.type !== 'list') { out.push({ label: spec.label, a: show(spec, a[spec.key]), b: show(spec, b[spec.key]) }); continue; }
    const la = (a[spec.key] ?? []) as any[], lb = (b[spec.key] ?? []) as any[];
    const ids = [...new Set([...la, ...lb].map((x) => x.id))];
    ids.forEach((id, i) => {
      const x = la.find((v) => v.id === id), y = lb.find((v) => v.id === id), name = (x ?? y).name ?? `${spec.itemName ?? 'item'} ${i + 1}`;
      if (!x) out.push({ label: name, a: '—', b: 'added' });
      else if (!y) out.push({ label: name, a: 'present', b: 'removed' });
      else for (const f of spec.fields ?? []) if (x[f.key] !== y[f.key]) out.push({ label: `${name} · ${f.label}`, a: `${x[f.key]} ${f.unit}`.trim(), b: `${y[f.key]} ${f.unit}`.trim() });
    });
  }
  return out;
}
