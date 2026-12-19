import { describe, expect, it } from 'vitest';
import { sweep } from '../diag/mecanique';
import { newXf } from '../xf';
import {
  compose,
  durations,
  timeline,
  type SceneSpec,
  type ScenePlan,
} from './compose';
import { contextOf, moveContextOf } from './contexte';
import { Gesture, Transit, newState } from './geste';
import { PRESTATIONS } from './plans.generated';
import { planGesture, verifyGesture, verifyMotion } from './plan';
import { floorOf } from './prestation';
import { cellCenter } from './ring';
import { sweepLayout } from './qualif';
import { TEST_SCENE, WEB } from './scenes';
import { OUVRAGES } from './registre';

/**
 * PORT-3D-SOLUTIONS-001-R7 — qualification reproductible de l'architecture de gestes.
 * Positif : chaque geste, la construction composée et son démontage sont sans interpénétration
 * (limite 0, pas de point ≤ 0,04 donc pénétration continue < PEN = 0,05). Stabilité : ajouter un geste
 * ne modifie aucun geste antérieur. Négatif : les défauts connus sont bien refusés.
 */
/** Toutes les variantes du registre : références R9 (variante 0) et compositions B de R10, grande et étroite. */
const CASES: readonly [string, SceneSpec, ScenePlan][] = OUVRAGES.flatMap((o) =>
  o.variants.flatMap((v): [string, SceneSpec, ScenePlan][] => [
    [v.key, v.wide, v.planWide as ScenePlan],
    [`${v.key}-compact`, v.narrow, v.planNarrow as ScenePlan],
  ])
);
const SLOW = 180_000;

describe.each(CASES)(
  'prestation %s : gestes indépendants',
  (_id, scene, plan) => {
    const floor = floorOf(scene);

    it(
      'chaque ouverture et chaque geste est qualifié seul (état initial → état final)',
      () => {
        for (const side of [0, 1] as const) {
          const q = verifyMotion(
            scene,
            new Transit(side, plan.moves[side]),
            -1,
            moveContextOf(scene, side, floor)
          );
          expect(q.hits, `ouverture ${side}`).toEqual([]);
          expect(q.maxStep).toBeLessThanOrEqual(0.04 + 1e-9);
        }
        scene.pieces.forEach((_p, i) => {
          const q = verifyGesture(
            scene,
            i,
            contextOf(scene, i, floor),
            plan.gestures[i]
          );
          expect(q.hits, `geste ${i}`).toEqual([]);
          expect(q.ok, `geste ${i}`).toBe(true);
        });
      },
      SLOW
    );

    it('chaque geste part et revient à la pose d’attente, la pièce au magasin puis à sa place', () => {
      scene.pieces.forEach((spec, i) => {
        const g = new Gesture(
          spec,
          plan.gestures[i],
          cellCenter(scene.magazine, spec.slot),
          scene.home[spec.side]
        );
        const st = newState();
        g.at(0, st);
        const start = [...st.cmd.wrist];
        g.at(g.dur, st);
        const end = [...st.cmd.wrist];
        for (let k = 0; k < 3; k += 1) {
          expect(start[k]).toBeCloseTo(scene.home[spec.side][k], 4);
          expect(end[k]).toBeCloseTo(scene.home[spec.side][k], 4);
        }
        expect(plan.gestures[i].t.a1).toBeLessThan(plan.gestures[i].t.pick);
        expect(plan.gestures[i].t.pick).toBeLessThan(plan.gestures[i].t.place);
        expect(plan.gestures[i].t.place).toBeLessThan(plan.gestures[i].t.rel);
      });
    });

    it(
      'construction : aucune pénétration interdite (balayage strict et validateur R5)',
      () => {
        const layout = compose(scene, plan);
        const strict = sweepLayout(layout, { floor, limit: 0 });
        expect(strict.violations).toEqual([]);
        expect(strict.maxPointStep).toBeLessThanOrEqual(0.04 + 1e-9);
        const r5 = sweep(layout, { floor, dwMax: 0.01 });
        expect(r5.violations).toEqual([]);
      },
      SLOW
    );

    it(
      'démontage (avancement décroissant) : aucune pénétration interdite',
      () => {
        const layout = compose(scene, plan);
        const back = sweepLayout(layout, { floor, limit: 0, reverse: true });
        expect(back.violations).toEqual([]);
        expect(back.maxPointStep).toBeLessThanOrEqual(0.04 + 1e-9);
      },
      SLOW
    );

    it('est une fonction pure de l’avancement, d’une durée cohérente avec son calendrier', () => {
      const layout = compose(scene, plan);
      const { total } = timeline(durations(plan), plan.starts);
      expect(layout.duration).toBe(Math.round(total * 1000));
      const a = newXf();
      const b = newXf();
      for (const list of [layout.g, layout.a, layout.o, layout.pods])
        list.forEach((place) => {
          place(0, a, 0.43);
          place(0, b, 0.9);
          place(0, b, 0.12);
          place(0, b, 0.43);
          expect({ ...b }).toEqual({ ...a });
        });
    });

    it(
      'continuité : aucune pièce ne saute pour un pas de 10 ms (interruption ou inversion à tout instant)',
      () => {
        const full = compose(scene, plan);
        const total = timeline(durations(plan), plan.starts).total;
        const a = newXf();
        const b = newXf();
        let worst = 0;
        for (const kind of ['g', 'a', 'o', 'pods', 'core'] as const)
          full[kind].forEach((place) => {
            place(0, a, 0);
            for (let t = 0.01; t <= total; t += 0.01) {
              place(0, b, t / total);
              worst = Math.max(
                worst,
                Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)
              );
              a.x = b.x;
              a.y = b.y;
              a.z = b.z;
            }
          });
        console.log(`CONTINUITE ${_id} pas max ${worst.toFixed(3)}`);
        // La vitesse maximale d'une pièce portée mesurée au plus 0,37 par 10 ms (R7 Web compris) ; au-delà de 0,5 on soupçonnerait un saut.
        expect(worst).toBeLessThan(0.5);
      },
      SLOW
    );

    it(
      'ajouter un geste ne modifie aucun geste antérieur (même calendrier, mêmes poses)',
      () => {
        const full = compose(scene, plan);
        const fullTotal = timeline(durations(plan), plan.starts).total;
        for (let k = 1; k < scene.pieces.length; k += 1) {
          const sub: SceneSpec = { ...scene, pieces: scene.pieces.slice(0, k) };
          const subPlan: ScenePlan = {
            moves: plan.moves,
            gestures: plan.gestures.slice(0, k),
            starts: (plan.starts ?? []).slice(0, 2 + k),
          };
          const prefix = compose(sub, subPlan);
          const prefixTotal = timeline(
            durations(subPlan),
            subPlan.starts
          ).total;
          // Jusqu'au départ du geste k, tout (bras compris) est identique : seule la durée totale change.
          const until = (plan.starts as number[])[2 + k];
          const a = newXf();
          const b = newXf();
          for (let t = 0; t < until; t += 0.1) {
            for (const kind of ['g', 'a', 'o', 'pods'] as const) {
              prefix[kind].forEach((place, i) => {
                place(0, a, t / prefixTotal);
                full[kind][i](0, b, t / fullTotal);
                // Au bruit flottant près (t / durée totale diffère d'un ulp) : les poses sont identiques.
                // L'éclat des flux ne s'allume qu'une fois l'ouvrage fini : il dépend de la fin de la scène, pas de la pose.
                for (const [key, v] of Object.entries(a))
                  if (key !== 'glow')
                    expect(
                      b[key as keyof typeof b],
                      `k=${k} ${kind}${i} ${key} t=${t.toFixed(1)}`
                    ).toBeCloseTo(v, 9);
              });
            }
          }
        }
      },
      SLOW
    );

    it(
      'replanifier un geste sur la scène tronquée juste avant lui redonne le plan figé',
      () => {
        const round = (_k: string, v: unknown): unknown =>
          typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v;
        // Geste planifiés en peu d'essais (les autres coûtent plusieurs dizaines de secondes de recherche).
        const cheap = scene.pieces
          .map((_p, i) => i)
          .filter((i) => i !== 2 && i !== 5 && i !== 6 && i !== 4);
        for (const i of cheap) {
          const sub: SceneSpec = {
            ...scene,
            pieces: scene.pieces.slice(0, i + 1),
          };
          const r = planGesture(sub, i, { attempts: 40, floor: floorOf(sub) });
          expect(r.plan, `geste ${i}`).not.toBeNull();
          expect(JSON.stringify(r.plan, round), `geste ${i}`).toBe(
            JSON.stringify(plan.gestures[i], round)
          );
        }
      },
      SLOW
    );

    it('le contexte d’un geste ne dépend que des gestes antérieurs', () => {
      scene.pieces.forEach((_p, i) => {
        const sub: SceneSpec = {
          ...scene,
          pieces: scene.pieces.slice(0, i + 1),
        };
        const a = contextOf(scene, i, floorOf(scene)).stat.map((b) => [
          b.c,
          b.h,
          b.u,
        ]);
        const b = contextOf(sub, i, floorOf(sub)).stat.map((b) => [
          b.c,
          b.h,
          b.u,
        ]);
        // Les alvéoles des gestes ultérieurs restent occupées dans les deux cas : mêmes volumes.
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
      });
    });
  }
);

describe('refus des défauts connus (tests négatifs)', () => {
  const floor = floorOf(WEB);
  const plan = PRESTATIONS.web;

  it(
    'une assise dans la couronne n’a aucun plan qualifié',
    () => {
      const scene: SceneSpec = {
        ...TEST_SCENE,
        pieces: [{ ...TEST_SCENE.pieces[0], seat: [0, -1.3, 3.4] }],
      };
      const r = planGesture(scene, 0, { attempts: 6, floor: floorOf(scene) });
      expect(r.plan).toBeNull();
      expect(r.best?.q.hits.length ?? 1).toBeGreaterThan(0);
    },
    SLOW
  );

  it(
    'une table d’orientation du poignet annulée est refusée par la qualification',
    () => {
      const index = 5;
      const broken = {
        ...plan.gestures[index],
        psi: plan.gestures[index].psi.map((v) =>
          typeof v === 'number' ? 0 : v
        ),
        theta: plan.gestures[index].theta.map((v) =>
          typeof v === 'number' ? 0 : v
        ),
      } as (typeof plan.gestures)[number];
      const q = verifyGesture(WEB, index, contextOf(WEB, index, floor), broken);
      // Si les tables d'origine étaient triviales, le défaut serait invisible : on exige ici un refus.
      expect(q.ok).toBe(false);
    },
    SLOW
  );

  it(
    'deux gestes de mains différentes lancés ensemble sur la même zone sont refusés',
    () => {
      const starts = [...(plan.starts as number[])];
      // Les gestes 1 (main droite) et 2 (main gauche) démarrent au même instant que le geste 0.
      starts[2] = 0.5;
      starts[3] = 0.5;
      starts[4] = 0.5;
      starts[5] = 0.5;
      const bad = compose(WEB, { ...plan, starts });
      const r = sweepLayout(bad, { floor, limit: 0 });
      expect(r.violations.length).toBeGreaterThan(0);
    },
    SLOW
  );

  it(
    'une assise confondue avec une pièce déjà posée n’a aucun plan qualifié',
    () => {
      const pieces = WEB.pieces.map((p, i) =>
        i === 1 ? { ...p, seat: WEB.pieces[0].seat } : p
      );
      const scene: SceneSpec = { ...WEB, pieces };
      const r = planGesture(scene, 1, { attempts: 6, floor });
      expect(r.plan).toBeNull();
    },
    SLOW
  );
});
