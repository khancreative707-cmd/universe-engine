import { useEffect, useState } from 'react';
import type { Experiment, ParamSpec, Params, Field } from '../../engine/simulation/types';
import { tidy, display, toSlider, fromSlider, selectPatch, SLIDER_STEPS } from '../params';
import { change } from '../intents';
import { Icon } from '../Icon';

interface NumberProps { id: string; label: string; unit?: string; value: number; min?: number; max?: number; step?: number; log?: boolean; hint?: string; onChange: (v: number) => void }
/** A slider paired with a numeric box. Typed values commit on Enter or blur and are clamped to the valid range. */
export function NumberControl(c: NumberProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [note, setNote] = useState('');
  useEffect(() => { setDraft(null); }, [c.value]);
  const min = c.min ?? 0, max = c.max ?? 1, log = !!c.log && min > 0;
  const commit = (text: string) => {
    setDraft(null);
    const v = text.trim() === '' ? NaN : Number(text);
    if (!Number.isFinite(v)) { setNote('Enter a number.'); return; }
    const next = tidy(v, c);
    setNote(v < min || v > max ? `Limited to ${display(min)} – ${display(max)}.` : '');
    if (next !== c.value) c.onChange(next);
  };
  return (
    <div className="control">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={c.id} className="control-label">{c.label}</label>
        <span className="flex items-baseline gap-1">
          <input className="num" type="number" inputMode="decimal" aria-label={`${c.label} value`} value={draft ?? display(c.value)} min={min} max={max} step={c.step ?? 'any'}
            onChange={(e) => { if ((e.nativeEvent as InputEvent).inputType) setDraft(e.target.value); else commit(e.target.value); }}
            onBlur={() => { if (draft !== null) commit(draft); }}
            onKeyDown={(e) => { if (e.key === 'Enter') commit(e.currentTarget.value); if (e.key === 'Escape') setDraft(null); }} />
          {c.unit ? <span className="unit">{c.unit}</span> : null}
        </span>
      </div>
      <input id={c.id} className="slider" type="range" min={log ? 0 : min} max={log ? SLIDER_STEPS : max} step={log ? 1 : c.step ?? 'any'}
        value={log ? toSlider(c.value, min, max) : c.value} aria-valuetext={`${display(c.value)} ${c.unit ?? ''}`}
        onChange={(e) => { setNote(''); const t = Number(e.target.value); c.onChange(tidy(log ? fromSlider(t, min, max) : t, c)); }} />
      {note ? <p className="hint warn" role="status">{note}</p> : c.hint ? <p className="hint">{c.hint}</p> : null}
    </div>
  );
}
function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} className="toggle" onClick={() => onChange(!on)}>
      <span>{label}</span><span className="switch" aria-hidden="true"><span /></span>
    </button>
  );
}
function ListControl({ spec, params }: { spec: ParamSpec; params: Params }) {
  const items = (params[spec.key] ?? []) as Record<string, any>[];
  const set = (next: Record<string, any>[]) => change({ [spec.key]: next });
  const field = (item: Record<string, any>, f: Field) => {
    const update = (v: any) => set(items.map((x) => (x.id === item.id ? { ...x, [f.key]: v } : x)));
    return f.type === 'toggle'
      ? <Toggle key={f.key} label={f.label} on={!!item[f.key]} onChange={update} />
      : <NumberControl key={f.key} id={`p-${spec.key}-${item.id}-${f.key}`} label={f.label} unit={f.unit} value={item[f.key]} min={f.min} max={f.max} step={f.step} onChange={update} />;
  };
  const full = items.length >= (spec.maxItems ?? 99), minimal = items.length <= (spec.minItems ?? 0);
  return (
    <fieldset className="list">
      <legend className="section-title">{spec.label}<span className="count">{items.length}{spec.maxItems ? ` / ${spec.maxItems}` : ''}</span></legend>
      {items.map((item, i) => {
        const name = item.name ?? `${spec.itemName ?? 'Item'} ${i + 1}`;
        return (
          <details key={item.id} className="item" open={items.length <= 2}>
            <summary><Icon name="chevron" size={14} /><span className="grow">{name}</span>
              {!minimal && <button type="button" className="icon-btn small" aria-label={`Remove ${name}`} onClick={(e) => { e.preventDefault(); set(items.filter((x) => x.id !== item.id)); }}><Icon name="trash" size={14} /></button>}
            </summary>
            <div className="item-body">{spec.fields?.map((f) => field(item, f))}</div>
          </details>
        );
      })}
      {items.length === 0 && <p className="hint">Nothing here yet. Add one below.</p>}
      <div className="flex flex-wrap gap-2">
        {spec.adders?.map((a) => <button key={a.label} type="button" className="btn" disabled={full} onClick={() => set([...items, a.make(params)])}><Icon name="plus" size={14} />{a.label}</button>)}
      </div>
    </fieldset>
  );
}
export function Controls({ exp, params }: { exp: Experiment; params: Params }) {
  return (
    <div className="controls">
      {exp.params.filter((s) => !s.when || s.when(params)).map((s) => {
        const id = `p-${s.key}`, value = params[s.key];
        if (value === undefined && s.type !== 'select') return null;
        if (s.type === 'range') return <NumberControl key={`${exp.id}-${s.key}`} id={id} label={s.label} unit={s.unit} value={value} min={s.min} max={s.max} step={s.step} log={s.log} hint={s.hint} onChange={(v) => change({ [s.key]: v })} />;
        if (s.type === 'toggle') return <Toggle key={s.key} label={s.label} on={!!value} onChange={(v) => change({ [s.key]: v })} />;
        if (s.type === 'list') return <ListControl key={`${exp.id}-${s.key}`} spec={s} params={params} />;
        return (
          <div className="control" key={s.key}>
            <label htmlFor={id} className="control-label">{s.label}</label>
            <select id={id} className="select" value={value ?? ''} onChange={(e) => change(selectPatch(s, e.target.value))}>
              {s.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            {s.hint ? <p className="hint">{s.hint}</p> : null}
          </div>
        );
      })}
    </div>
  );
}
