import {
  RIG_CUBES,
  STACK_BOX,
  STACK_FAMILIES,
  TECH_SIZE,
  TECH_SLOTS,
  UNFOLD_RADIAL,
  faceYaw,
  rigOffset,
  techOffset,
} from '../stackLayout';
import { pulse, techSignal } from './signal';
import type {
  ConceptState,
  Orient,
  PartSpec,
  PartStyle,
  RigStyle,
  StackConcept,
} from './types';

/**
 * PORT-3D-STACK-001 — le cube technologique de cavités, conservé tel quel
 * comme « Stack actuelle » : vingt-quatre modules sur quatre panneaux en
 * moulinet, ossature et noyaux faits de cubes de l'horloge.
 */
const FACE_ORIENT: Record<string, Orient> = {
  '0:1': 'up',
  '1:0': 'east',
  '0:-1': 'back',
  '-1:0': 'west',
};
const PRIMARY_CAVITY: readonly [number, number] = [2, 2];
const SMALL_CAVITY: readonly [number, number] = [0.9, 0.9];

const parts: PartSpec[] = TECH_SLOTS.map((slot) => {
  const family = STACK_FAMILIES[slot.family];
  const small = !slot.primary && slot.index % 2 === 0;
  const cavity = slot.primary
    ? PRIMARY_CAVITY
    : small
      ? SMALL_CAVITY
      : undefined;
  return {
    shape: { k: 'box', cavity },
    size: [TECH_SIZE, TECH_SIZE, TECH_SIZE],
    finish: slot.primary || slot.index % 2 === 1 ? 'alu' : 'graphite',
    x: slot.x,
    y: slot.y,
    z: slot.z,
    orient: FACE_ORIENT[`${family.normal[0]}:${family.normal[1]}`] ?? 'up',
    yaw: 0,
    role: `Technologie ${slot.name} · famille ${family.id}`,
  };
});

function part(i: number, s: ConceptState): PartStyle {
  const slot = TECH_SLOTS[i];
  const out = techSignal(i, s);
  // Cette création lit « par produit » à l'échelle de la famille (preuves de la page).
  const matches = s.family ? s.family[slot.family] : true;
  out.dim = matches ? 0 : 0.62 * s.signal;
  out.glow =
    s.on > 0.001 && slot.family === s.selected
      ? (slot.index === s.component ? 0.75 : 0.26) * s.on
      : s.family && matches
        ? 0.12 * s.signal
        : 0;
  if (s.amount > 0.0001 || s.on > 0.001) {
    const offset = techOffset(slot, {
      amount: s.amount,
      selected: s.selected,
      component: s.component,
    });
    out.dx = offset[0];
    out.dy = offset[1];
    out.dz = offset[2];
  }
  return out;
}

function rig(i: number, s: ConceptState): RigStyle {
  const cube = RIG_CUBES[i];
  const offset = rigOffset(cube, {
    amount: s.amount,
    selected: s.selected,
    component: s.component,
  });
  const matches = s.family ? s.family[cube.family] : true;
  const selected = s.on > 0.001 && cube.family === s.selected;
  let level = !matches ? 0 : selected ? 1 : s.family ? 0.7 : 0.34;
  if (selected && cube.role !== 'core' && s.time > 0) {
    // Impulsion le long de l'ossature de la famille choisie : poteau vers le bas, cadre en cercle.
    const length = cube.role === 'post' ? 12 : 48;
    const position =
      cube.role === 'post' ? 1 - cube.index / length : cube.index / length;
    level = pulse(position, s.time);
  }
  const strength =
    s.signal > 0.001
      ? level * (selected ? s.on : s.signal) * (cube.role === 'core' ? 1 : 0.85)
      : 0;
  return {
    x: cube.x + offset[0],
    y: cube.y + offset[1],
    z: cube.z + offset[2],
    scale: cube.size,
    tone: cube.role === 'core' ? 1 : 0,
    light: selected ? 0 : strength,
    accent: selected ? strength : 0,
  };
}

export const CUBE_CONCEPT: StackConcept = {
  id: 'cube',
  parts,
  extras: [],
  rigCount: RIG_CUBES.length,
  box: {
    halfX: STACK_BOX.halfX,
    halfZ: STACK_BOX.halfZ,
    height: STACK_BOX.height,
  },
  unfold: { w: 2 * UNFOLD_RADIAL * 1.25, h: 3 },
  view: {
    yaw: 0.34,
    pitch: 0.36,
    stageYaw: -0.42,
    stagePitch: 0.26,
    fit: 0.78,
    widen: 1,
  },
  part,
  rig,
  auxTargets: (t) => [faceYaw(t.selected)],
  auxAngle: [0],
  spin: (aux) => aux[0] ?? 0,
};
