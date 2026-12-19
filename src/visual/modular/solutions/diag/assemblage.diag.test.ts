import { it } from 'vitest';
import fs from 'node:fs';

// Planificateur d'assemblage sous contraintes (hors ligne) :
//   TUNE=web,fullstack,... [COMPACT=1] npx vitest run <ce fichier> --silent=false --reporter=verbose --testTimeout=3000000
// Pour chaque geste (une main, un paquet), évalue le volume complet des bras et des pièces avec le validateur
// sur toute la fenêtre du geste, et retient la prise, la pré-saisie et le dégagement qui suppriment les conflits.
// Un geste qui reste en conflit est signalé : il faut alors réviser l'ordre ou la disposition du scénario.
import { RAW_SCRIPTS, applyTunes, compactScript } from './r5';
import { compile, type ActionTune, type Script } from '../constructeur';
import { TUNES } from '../tunes.generated';
import { sceneAt, checkPose, type FloorFrame } from './mecanique';
import type { Layout } from '../xf';

const Z = 0; // repère d'écriture (voir layouts.ts)
void Z;

/**
 * Score d'un geste sur sa fenêtre : conflits du validateur, plus deux contraintes strictes qui rejettent
 * le candidat (score immense) — la main doit rester sur la pièce qu'elle porte, et aucune pièce ne saute.
 */
const REJET = 1e6;
const windowScore = (
  layout: Layout,
  a0: number,
  a1: number,
  floor: FloorFrame | undefined
): number => {
  let score = 0;
  // Contact main/pièce vérifié à pas fin (un écart bref passerait entre deux relevés de conflits).
  for (let w = a0; w <= a1; w += 0.001) {
    const probe = layout.probe(w);
    for (const side of [0, 1] as const)
      if (probe.holding[side] && probe.miss[side] > 0.1)
        return REJET + probe.miss[side];
  }
  for (let w = a0; w <= a1; w += 0.003) {
    const boxes = sceneAt(layout, w, 0);
    const probe = layout.probe(w);
    for (const side of [0, 1] as const)
      if (probe.holding[side] && probe.miss[side] > 0.1)
        return REJET + probe.miss[side];
    const next = sceneAt(layout, w + 0.001, 0);
    for (let i = 0; i < boxes.length; i += 1)
      if (
        Math.hypot(
          next[i].c[0] - boxes[i].c[0],
          next[i].c[1] - boxes[i].c[1],
          next[i].c[2] - boxes[i].c[2]
        ) > 1.4
      )
        return REJET;
    for (const v of checkPose(boxes, w, { held: probe.held, floor }))
      score += v.depth * v.depth + 0.05;
  }
  return score;
};

it.skipIf(!process.env.TUNE)('assemblage', async () => {
  const ids = (process.env.TUNE ?? '').split(',');
  const compact = Boolean(process.env.COMPACT);
  const out: Record<string, Record<string, ActionTune>> = JSON.parse(
    JSON.stringify(TUNES)
  );
  const layoutsMod = await import('../layouts');
  void layoutsMod;
  const unresolved: string[] = [];
  for (const id of ids) {
    const raw = RAW_SCRIPTS.find((s) => s.id === id) as Script;
    const key = compact ? `${id}-compact` : id;
    const base: Script = compact ? compactScript(raw) : raw;
    const tunes: Record<string, ActionTune> = { ...(out[key] ?? {}) };
    const run = (t: Record<string, ActionTune>): Layout =>
      compile(applyTunes(base, t));
    const floorOf = (l: Layout): FloorFrame | undefined =>
      compact
        ? undefined
        : {
            centreY: 0,
            extentH: l.extent.h,
            scale: 1.22,
            pitch: l.view.pitch + 0.06,
          };
    for (let pass = 0; pass < 2; pass += 1) {
      let layout = run(tunes);
      const wins = [...layout.windows].sort((a, b) => a.a0 - b.a0);
      for (const win of wins) {
        const k = `${win.chunk}:${win.side}`;
        const cur = windowScore(layout, win.a0, win.end, floorOf(layout));
        if (cur === 0) continue;
        const sign = win.side === 0 ? -1 : 1;
        const chunkDef = base.chunks[win.chunk];
        const routes: ActionTune[] = [];
        for (const ga of [0.12, 0.3, 0.5])
          for (const lift of [0, 1.2, 2.4, 3.6])
            for (const frac of [0.5, 0.15])
              for (const len of [undefined, 1.6, 3.2])
                routes.push({
                  route: { ga, lift, frac, ...(len ? { len } : {}) },
                });
        const dims: [string, ActionTune[]][] = [
          ['route', routes],
          [
            'lift',
            (
              [
                [sign * 0.6, 1.2, 0.5],
                [0, 2.4, 0.5],
                [0, 3.2, 0],
                [sign * 1.5, 2.0, 1.5],
                [0, 1.6, 2.6],
                [sign * 3, 1.4, 0.5],
                [0, 2.0, -1.0],
                [-sign * 1.5, 2.4, 1.0],
              ] as [number, number, number][]
            ).map((lift) => ({ lift })),
          ],
          [
            'pre',
            (
              [
                [0, 1.5, 0],
                [0, 2.5, 0],
                [0, 1.5, 1.5],
                [sign * 1.5, 1.8, 0.8],
                [-sign * 1.5, 1.8, 0.8],
                [0, 3.0, 1.0],
              ] as [number, number, number][]
            ).map((pre) => ({ pre })),
          ],
          [
            'grip',
            (() => {
              const order = chunkDef.members
                .map((m, i) => ({ i, y: m.at[1] + m.size[1] / 2 }))
                .sort((a, b) => b.y - a.y)
                .slice(0, 5);
              const list: ActionTune[] = [];
              for (const { i } of order)
                for (const lat of [
                  0,
                  sign * 0.45,
                  sign * 1.5,
                  -sign * 1.5,
                  sign * 3,
                ])
                  list.push({ grip: { m: i, lat } });
              return list;
            })(),
          ],
        ];
        let best = cur;
        for (const [dim, cands] of dims) {
          for (const c of cands) {
            const trial = { ...tunes, [k]: { ...(tunes[k] ?? {}), ...c } };
            const l2 = run(trial);
            const w2 = l2.windows.find(
              (x) => x.chunk === win.chunk && x.side === win.side
            );
            if (!w2) continue;
            const sc = windowScore(l2, w2.a0, w2.end, floorOf(l2));
            if (sc < best - 1e-9) {
              best = sc;
              tunes[k] = trial[k];
            }
            if (best === 0) break;
          }
          void dim;
          if (best === 0) break;
        }
        layout = run(tunes);
        if (best > 0) unresolved.push(`${key} ${k} ${best.toFixed(2)}`);
        console.log(
          'TUNE',
          key,
          'pass',
          pass,
          'geste',
          k,
          'avant',
          cur.toFixed(2),
          'après',
          best.toFixed(2),
          JSON.stringify(tunes[k] ?? {})
        );
      }
    }
    out[key] = tunes;
  }
  console.log('NONRESOLU', unresolved.length, unresolved.join(' | '));
  const text = `import type { ActionTune } from './constructeur';

/** GÉNÉRÉ par diag/assemblage.diag.test.ts — réglages de gestes (prise, pré-saisie, dégagement) par variante. */
export const TUNES: Readonly<
  Record<string, Readonly<Record<string, ActionTune>>>
> = ${JSON.stringify(out)};
`;
  fs.writeFileSync('src/visual/modular/solutions/tunes.generated.ts', text);
});
