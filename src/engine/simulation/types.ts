import type { Scene } from '../renderer/scene';
import type { View } from '../renderer/camera';
import type { V3 } from '../math/vec';

export type LabId = 'universe' | 'gravity' | 'mechanics' | 'waves' | 'electricity' | 'optics' | 'fluids';
export type Params = Record<string, any>;
export interface Field { key: string; label: string; unit: string; min: number; max: number; step: number; type?: 'range' | 'toggle' }
export interface ParamSpec {
  key: string; label: string; type: 'range' | 'toggle' | 'select' | 'list';
  unit?: string; min?: number; max?: number; step?: number; log?: boolean; hint?: string;
  /** Changing this value restarts the simulation because it is an initial condition. */
  reset?: boolean;
  /** Extra parameter changes implied by choosing a value (presets). */
  expand?: (value: any) => Params;
  options?: { value: string; label: string }[];
  when?: (p: Params) => boolean;
  /** For editable object lists (planets, charges, resistors). */
  fields?: Field[]; maxItems?: number; minItems?: number; itemName?: string;
  adders?: { label: string; make: (p: Params) => Record<string, any> }[];
}
export interface Measure { label: string; value: string; raw?: number; tone?: 'good' | 'warn' | 'bad' }
export interface Chart {
  title: string; x: string; y: string;
  series: { name: string; pts: [number, number][]; color?: string; dashed?: boolean }[];
  marker?: [number, number];
}
export interface Equation { tex: string; title: string; vars: [string, string, string][] }
export interface Learn { observe: string; law: string; variables: string; why: string; world: string }
export interface WhatIf { label: string; note: string; apply: (p: Params) => Params }
export interface DrawCtx { time: number; simTime: number; selected: string | null; compare: boolean }
export interface Inspect { title: string; subtitle?: string; rows: Measure[]; note?: string; links?: { label: string; exp: string; params?: Params }[] }
export interface Action<S> { id: string; label: string; primary?: boolean; run: (s: S, p: Params, set: (patch: Params) => void) => void; enabled?: (s: S, p: Params) => boolean }

export interface Experiment<S = any> {
  id: string; lab: LabId; name: string; blurb: string;
  /** Wait for the user to press play or launch. */
  startPaused?: boolean;
  params: ParamSpec[];
  defaults: Params;
  view: View | ((p: Params) => View);
  /** Present for time-dependent models. `dt` is the fixed integration step, `rate` the simulated time per real second at 1×. */
  clock?: { dt: number | ((p: Params) => number); rate: number | ((p: Params) => number); unit: string; format?: (t: number, p: Params) => string };
  init: (p: Params) => S;
  step?: (s: S, p: Params, dt: number) => void;
  /** Called when a non-reset parameter changes. */
  update?: (s: S, p: Params) => void;
  measure: (s: S, p: Params, t: number) => Measure[];
  draw: (s: S, p: Params, g: Scene, ctx: DrawCtx) => void;
  equations: Equation[];
  assumptions: string[];
  learn: Learn;
  whatIfs: WhatIf[];
  challenge?: { title: string; prompt: string; check: (s: S, p: Params, t: number) => { pass: boolean; status: string } };
  actions?: Action<S>[];
  inspect?: (id: string, s: S, p: Params) => Inspect | null;
  drag?: { plane: 'xy' | 'xz'; start?: (id: string, s: S) => void; move: (id: string, point: V3, s: S, p: Params, set: (patch: Params) => void, t: number) => void; end?: (s: S) => void };
  chart?: (s: S, p: Params) => Chart | null;
  /** Short on-screen note about visual scaling, shown over the viewport. */
  scaleNote?: string;
}
export const defineExperiment = <S>(e: Experiment<S>): Experiment<S> => e;
