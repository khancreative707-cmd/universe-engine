import type { Experiment, LabId } from '../engine/simulation/types';
import { universe } from './universe/experiment';
import { gravity } from './gravity';
import { mechanics } from './mechanics';
import { waves } from './waves';
import { electricity } from './electricity';
import { optics } from './optics';
import { fluids } from './fluids';

export interface Lab { id: LabId; name: string; short: string; summary: string; tint: string; experiments: Experiment[] }
export const LABS: Lab[] = [
  { id: 'gravity', name: 'Gravity & Orbital Mechanics', short: 'Gravity', tint: '#8f9bff', summary: 'Integrate orbits, build planetary systems, escape planets and probe black holes.', experiments: gravity },
  { id: 'mechanics', name: 'Classical Mechanics', short: 'Mechanics', tint: '#f2b366', summary: 'Projectiles, forces, friction, collisions and pendulums in a test chamber.', experiments: mechanics },
  { id: 'waves', name: 'Waves & Sound', short: 'Waves', tint: '#57d6d0', summary: 'Travelling, standing and interfering waves, and the Doppler effect.', experiments: waves },
  { id: 'electricity', name: 'Electricity & Magnetism', short: 'Electromagnetism', tint: '#6fb4ff', summary: 'Charges, fields, circuits and electromagnetic induction.', experiments: electricity },
  { id: 'optics', name: 'Optics & Light', short: 'Optics', tint: '#d79bff', summary: 'Trace rays through mirrors, interfaces, prisms and lenses.', experiments: optics },
  { id: 'fluids', name: 'Fluid Mechanics', short: 'Fluids', tint: '#4fb8e8', summary: 'Pressure, buoyancy, Bernoulli flow and viscosity.', experiments: fluids },
];
export const ALL: Experiment[] = [universe, ...LABS.flatMap((l) => l.experiments)];
export const experiment = (id: string) => ALL.find((e) => e.id === id) ?? universe;
export const labOf = (id: LabId) => LABS.find((l) => l.id === id);
