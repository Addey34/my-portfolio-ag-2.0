import { describe, expect, it } from 'vitest';
import { aigenAtelier007 } from './aigen/atelier007';
import { contactAtelier007 } from './contact/atelier007';
import { guardianAtelier007 } from './siteguardian/atelier007';
import { aigenScene as baseAigen } from './aigen/scene';
import { contactScene as baseContact } from './contact/scene';
import { siteguardianScene as baseGuardian } from './siteguardian/scene';
import {
  aigenScene,
  contactScene,
  siteguardianScene,
  readReview007,
  review007Demand,
} from './review007';
import type { SelFrame, SelectionScene } from './selection/kit';
import { newXf, type Xf } from './solutions/xf';

const frame = (
  compact: boolean,
  time: number,
  extra: Partial<SelFrame> = {}
): SelFrame => ({ compact, time, focus: [], leave: 0, ...extra });

function poses(scene: SelectionScene, f: SelFrame): Xf[] {
  return [...scene.g, ...scene.a, ...scene.o].map((place) => {
    const p = newXf();
    place(f, p);
    return p;
  });
}

/** Demi-emprise projetée, y compris les barres et panneaux tournés. */
function bounded(scene: SelectionScene, p: Xf): boolean {
  const { qx: x, qy: y, qz: z, qw: w, sx: a, sy: b, sz: c } = p;
  const rx =
    (Math.abs(1 - 2 * (y * y + z * z)) * a +
      Math.abs(2 * (x * y - z * w)) * b +
      Math.abs(2 * (x * z + y * w)) * c) /
    2;
  const ry =
    (Math.abs(2 * (x * y + z * w)) * a +
      Math.abs(1 - 2 * (x * x + z * z)) * b +
      Math.abs(2 * (y * z - x * w)) * c) /
    2;
  return (
    Object.values(p).every(Number.isFinite) &&
    a >= 0 &&
    b >= 0 &&
    c >= 0 &&
    Math.abs(Math.hypot(x, y, z, w) - 1) < 1e-6 &&
    Math.abs(p.x) + rx <= scene.extent.w / 2 + 1e-6 &&
    Math.abs(p.y) + ry <= scene.extent.h / 2 + 1e-6
  );
}

describe('PORT-TRIO-007 — isolation et géométrie des prototypes', () => {
  it('ne change pas le parcours normal ni le build de production', () => {
    expect(readReview007('?atelier007=1', false)).toBe(false);
    expect(readReview007('', true)).toBe(false);
    expect(readReview007('?atelier007=0', true)).toBe(false);
    expect(readReview007('?atelier007=1', true)).toBe(true);
    expect(aigenScene).toBe(baseAigen);
    expect(siteguardianScene).toBe(baseGuardian);
    expect(contactScene).toBe(baseContact);
    expect(review007Demand('g')).toBe(0);
  });

  for (const compact of [false, true]) {
    it(`AIGen : cadre, départ et états de tâches (${compact})`, () => {
      const scene = aigenAtelier007(compact);
      const sample = (f: SelFrame) => poses(scene, f);
      for (let t = 0; t <= 54; t += 0.75)
        expect(sample(frame(compact, t)).every((p) => bounded(scene, p))).toBe(
          true
        );
      for (const s of [-1, 0, 1, 2, 3, 4])
        expect(
          sample(frame(compact, 0, { run: [{ s, p: 0.6 }] })).every((p) =>
            bounded(scene, p)
          )
        ).toBe(true);
      const success = sample(frame(compact, 0, { run: [{ s: 2, p: 1 }] }));
      const failure = sample(frame(compact, 0, { run: [{ s: 3, p: 1 }] }));
      expect(success).not.toEqual(failure);
      // Le registre persiste quand une tâche change d'état ; le signal de
      // calcul apparaît séparément sans faire téléporter son enregistrement.
      const records = [0, 1, 2, 3, 4].map((s) =>
        sample(frame(compact, 0, { run: [{ s, p: 0.6 }] })).slice(-5)
      );
      const at = (p: Xf) => [p.x, p.y, p.z];
      expect(records.map((p) => at(p[0]))).toEqual(
        records.map(() => at(records[0][0]))
      );
      expect(records.map((p) => p[4].sx > 0)).toEqual([
        false,
        true,
        false,
        false,
        false,
      ]);
      expect(
        sample(frame(compact, 0, { depart: 1 })).every(
          (p) => p.sx === 0 && p.sy === 0 && p.sz === 0
        )
      ).toBe(true);
      const rest = sample(frame(compact, 0));
      sample(frame(compact, 17));
      expect(sample(frame(compact, 0))).toEqual(rest);
    });

    it(`SiteGuardian : cadre, historique et état du service (${compact})`, () => {
      const scene = guardianAtelier007(compact);
      const sample = (f: SelFrame) => poses(scene, f);
      for (let t = 0; t <= 48; t += 0.75)
        expect(sample(frame(compact, t)).every((p) => bounded(scene, p))).toBe(
          true
        );
      for (const s of [0, 1, 2, 3])
        for (const active of [false, true])
          expect(
            sample(
              frame(compact, 0, { diag: { s, active, hist: [1, 0, 1] } })
            ).every((p) => bounded(scene, p))
          ).toBe(true);
      const incident = sample(
        frame(compact, 0, { diag: { s: 2, active: true, hist: [0] } })
      );
      const recovery = sample(
        frame(compact, 0, { diag: { s: 0, active: false, hist: [1] } })
      );
      expect(incident).not.toEqual(recovery);
      expect(
        sample(frame(compact, 0, { depart: 1 })).every(
          (p) => p.sx === 0 && p.sy === 0 && p.sz === 0
        )
      ).toBe(true);
      const rest = sample(frame(compact, 0));
      sample(frame(compact, 17));
      expect(sample(frame(compact, 0))).toEqual(rest);
    });

    it(`Contact : emprise tournée et cachet réversible à temps égal (${compact})`, () => {
      const scene = contactAtelier007(compact);
      const sample = (f: SelFrame) => poses(scene, f);
      for (let i = 0; i <= 100; i++)
        expect(
          sample(frame(compact, 0, { seat: i / 100 })).every((p) =>
            bounded(scene, p)
          )
        ).toBe(true);
      const rest = sample(frame(compact, 0));
      expect(sample(frame(compact, 98))).toEqual(rest);
      expect(sample(frame(compact, 0, { seat: 0 }))).not.toEqual(rest);
      sample(frame(compact, 0, { seat: 0.37 }));
      expect(sample(frame(compact, 0))).toEqual(rest);
      expect(sample(frame(compact, 0, { seat: 1 }))).toEqual(rest);
    });
  }
});
