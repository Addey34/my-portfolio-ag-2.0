import { it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import {
  checkPose,
  label,
  clearanceAboveFloor,
  summarise,
  type FloorFrame,
  type Violation,
} from './mecanique';
import { sceneOfState, stackPieces } from './transitions';
import { FORMATION_BOUNDS } from '../../journeyFormations';

const FB = FORMATION_BOUNDS[2];
const smoothT = (v: number): number => v * v * (3 - 2 * v);

// DIAG=1 SEED=n npx vitest run diag/transitions.diag.test.ts --silent=false
// Mesure : sol, pénétrations et sauts pendant l'entrée (build), la sortie (exit) et la reconfiguration.
it.skipIf(!process.env.DIAG)(
  'transitions',
  async () => {
    vi.resetModules();
    const seed = Number(process.env.SEED ?? 0);
    const g = await import('../gestes/graine');
    g.fixerGraine(seed);
    const blend = await import('../blend');
    const lay = await import('../layouts');
    const out = (s: string): void => console.log(s);
    for (const compact of [0, 1]) {
      const layouts = compact ? lay.COMPACT_LAYOUTS : lay.LAYOUTS;
      const lays = [0, 1, 2, 3].map((i) => layouts[i]);
      const pieces = stackPieces(lays);
      // Sans cette réserve, toutes les places du totem sont absentes du diagnostic.
      for (const kind of ['g', 'a', 'o'] as const)
        blend.setSelectionPieceCount(
          kind,
          pieces.filter((p) => p.kind === kind).length
        );
      for (const phase of ['build', 'exit'] as const) {
        const vio: Violation[] = [];
        const peaks = new Map<string, { depth: number; details: string }>();
        const config = Number(process.env.CONFIG ?? 0);
        const replay: string[] = [];
        let slabPeak = 0;
        let openPeak = 0;
        let openPair = '';
        const slabs = new Set<string>();
        const base = new Map<string, number>();
        let minFloor = Infinity;
        let worst = '';
        let n = 0;
        for (let t = 0; t <= 1.0001; t += 0.02) {
          const sol = {
            build: phase === 'build' ? t : 1,
            exit: phase === 'exit' ? t : 0,
            a: config,
            b: config,
            k: 0,
            wa: phase === 'build' ? 0 : 1,
            wb: phase === 'build' ? 0 : 1,
            compact,
          };
          const L = lays[config];
          const view = phase === 'exit' ? blend.solutionView(sol) : L.view;
          const e = sceneOfState(
            pieces,
            lays,
            (kind, id, slot, stack, o) =>
              blend.solvePiece(kind, id, slot, stack, sol, 3.3, 0.3, o),
            0.3,
            config
          );
          if (phase === 'exit') replay.push(JSON.stringify(e.poses));
          const floor: FloorFrame = {
            centreY: 0,
            extentH:
              phase === 'build'
                ? FB.height + (L.extent.h - FB.height) * smoothT(t)
                : blend.solutionExtent(sol).h,
            scale: 1.22,
            pitch: view.pitch + 0.06,
          };
          const v = checkPose(e.boxes, t, { held: [-1, -1], floor });
          vio.push(...v);
          if (t === 0)
            for (const b of e.boxes)
              if (b.role.c === 'piece' && Math.max(...b.h) > 1)
                slabs.add(label(b));
          if (phase === 'exit')
            for (const hit of v) {
              if (hit.kind !== 'piece-piece') continue;
              const key = hit.a + '/' + hit.b;
              if (
                (slabs.has(hit.a) || slabs.has(hit.b)) &&
                hit.depth > openPeak
              ) {
                const bodies = e.boxes.filter(
                  (b) => label(b) === hit.a || label(b) === hit.b
                );
                if (
                  bodies.some(
                    (b) => slabs.has(label(b)) && 2 * Math.max(...b.h) > 0.68
                  )
                ) {
                  openPeak = hit.depth;
                  openPair = [
                    t.toFixed(2),
                    ...bodies.map(
                      (b) =>
                        b.kind +
                        b.slot +
                        ' ' +
                        b.h.map((d) => (2 * d).toFixed(2)).join('×')
                    ),
                  ].join(' ');
                }
              }
              if ((peaks.get(key)?.depth ?? 0) >= hit.depth) continue;
              const parts = e.boxes.filter(
                (b) => label(b) === hit.a || label(b) === hit.b
              );
              if (slabs.has(hit.a) || slabs.has(hit.b))
                slabPeak = Math.max(slabPeak, hit.depth);
              peaks.set(key, {
                depth: hit.depth,
                details: [
                  t.toFixed(2),
                  key,
                  ...parts.map(
                    (b) =>
                      b.kind +
                      b.slot +
                      ' ' +
                      b.h.map((d) => (2 * d).toFixed(2)).join('×')
                  ),
                ].join(' '),
              });
            }
          // Le groupe tourne en lacet avant de s'incliner : le plan du sol dépend de la profondeur tournée.
          const cy = Math.cos(view.yaw);
          const sy = Math.sin(view.yaw);
          const rot = (
            u: [number, number, number]
          ): [number, number, number] => [
            u[0] * cy + u[2] * sy,
            u[1],
            -u[0] * sy + u[2] * cy,
          ];
          for (const b of e.boxes) {
            const cl = clearanceAboveFloor(
              { ...b, c: rot(b.c), u: [rot(b.u[0]), rot(b.u[1]), rot(b.u[2])] },
              floor
            );
            // Pièce déjà sous le plan dans la Stack synthétique : hors mesure (la Stack n'est pas qualifiée ici).
            const base0 = base.get(`${b.kind}${b.slot}`);
            if (t === 0) base.set(`${b.kind}${b.slot}`, cl);
            if (base0 !== undefined && base0 < -0.06) continue;
            if (cl < minFloor) {
              minFloor = cl;
              worst = `t=${t.toFixed(2)} ${b.kind}${b.slot} ${b.c.map((x) => x.toFixed(1))}`;
            }
          }
          n += 1;
        }
        const kinds = new Map<string, number>();
        if (phase === 'exit') {
          let t = 0;
          const steps = replay.map(() => {
            const here = t;
            t += 0.02;
            return here;
          });
          for (let i = steps.length - 1; i >= 0; i--) {
            const sol = {
              build: 1,
              exit: steps[i],
              a: config,
              b: config,
              k: 0,
              wa: 1,
              wb: 1,
              compact,
            };
            const back = sceneOfState(
              pieces,
              lays,
              (kind, id, slot, stack, o) =>
                blend.solvePiece(kind, id, slot, stack, sol, 3.3, 0.3, o),
              0.3,
              config
            );
            if (JSON.stringify(back.poses) !== replay[i])
              throw new Error('Retour différent à ' + steps[i]);
          }
          out(
            [
              'dalle',
              seed,
              compact,
              config,
              slabPeak.toFixed(5),
              steps.length,
              openPeak.toFixed(5),
              openPair,
              Math.max(
                0,
                ...vio
                  .filter((v) => v.kind === 'piece-piece')
                  .map((v) => v.depth)
              ).toFixed(5),
            ].join(' ')
          );
        }
        for (const p of [...peaks.values()]
          .sort((a, b) => b.depth - a.depth)
          .slice(0, 8))
          out('pic ' + p.depth.toFixed(3) + ' ' + p.details);
        for (const v of vio)
          kinds.set(v.kind, Math.max(kinds.get(v.kind) ?? 0, v.depth));
        out(
          `seed ${seed} compact ${compact} ${phase}: ${n} états, minFloor ${minFloor.toFixed(2)} (${worst}), violations ${vio.length} ${JSON.stringify([...kinds])}`
        );
        for (const s of summarise(
          vio.filter((v) => v.kind === 'piece-piece')
        ).slice(0, 3))
          out('   ' + JSON.stringify(s));
      }
      if (process.env.PROFILE) {
        const keys = [
          'leave',
          'depart',
          'dep2',
          'dep3',
          'dep4',
          'dep5',
        ] as const;
        const state: import('../blend').SolState = {
          build: 1,
          exit: 1,
          a: 0,
          b: 0,
          k: 0,
          wa: 1,
          wb: 1,
          compact,
        };
        const pose = lay.newXf();
        for (const key of keys) {
          const hash = createHash('sha256');
          const times: number[] = [];
          for (let frame = 0; frame < 140; frame++) {
            state[key] = (1 + (frame % 20)) / 21;
            const start = performance.now();
            for (const p of pieces) {
              blend.solvePiece(
                p.kind,
                p.id,
                p.slot,
                p.stack,
                state,
                3.3,
                0.3,
                pose
              );
              if (frame < 20) hash.update(JSON.stringify(pose));
            }
            if (frame >= 40) times.push(performance.now() - start);
          }
          times.sort((a, b) => a - b);
          out(
            [
              'profil',
              compact,
              key,
              hash.digest('hex').slice(0, 16),
              times[50].toFixed(3),
              times[95].toFixed(3),
            ].join(' ')
          );
          state[key] = 1;
        }
      }
    }
  },
  600000
);
