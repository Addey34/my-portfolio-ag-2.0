import { describe, expect, it } from 'vitest';
import { newXf } from '../solutions/layouts';
import type { SelFrame } from '../selection';
import { aigenScene } from '../aigen/scene';
import { galaxyScene } from '../galaxy';
import { selectionScene } from '../selection';
import { magnotesScene } from '../magnotes/scene';
import { ludoraScene } from '../ludora/scene';
import { siteguardianScene } from './scene';
import {
  CHECKS,
  COLS,
  CYCLE,
  PAGES,
  PAGE_OPEN,
  PAGE_RECOVERY,
  POSTER,
  REST_U,
  S,
  STRIP,
  beaconAt,
  pageAt,
  phaseOf,
  portalRow,
  probeAt,
  stripAt,
  type PageView,
  type ProbeView,
} from './model';

const view = (): PageView => ({
  s: 0,
  tone: 0,
  glow: 0,
  ev: 0,
  flag: 0,
  frame: 0,
  cage: 0,
  relief: 0,
});
const at = (page: number, u: number): PageView => pageAt(page, u, view());

describe('SiteGuardian : séquence écrite, déterministe', () => {
  it('le repos est la synthèse : instant de la poster dans le cycle, jamais tiré au hasard', () => {
    expect(POSTER).toBeCloseTo(REST_U * CYCLE, 12);
    expect(phaseOf(POSTER)).toBeCloseTo(REST_U, 12);
    expect(phaseOf(-1)).toBeCloseTo((CYCLE - 1) / CYCLE, 12);
    expect(phaseOf(CYCLE * 3 + 5)).toBeCloseTo(5 / CYCLE, 9);
  });

  it('même instant, même image : aucune dépendance à l’ordre des appels', () => {
    const times = [0.1, 0.33, 0.5, 0.9, 0.6, 0.1, 0.33];
    const first = times.map((u) => PAGES && at(PAGE_RECOVERY, u));
    const again = times.map((u) => at(PAGE_RECOVERY, u));
    expect(again).toEqual(first);
    expect(first[0]).toEqual(first[5]);
    expect(first[1]).toEqual(first[6]);
  });

  it('les vérifications sont ordonnées, une par page au premier passage, puis le scan partiel', () => {
    for (let i = 1; i < CHECKS.length; i += 1)
      expect(CHECKS[i].t).toBeGreaterThan(CHECKS[i - 1].t);
    const first = CHECKS.slice(0, PAGES);
    expect(first.map((c) => c.page)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    const partial = CHECKS.slice(PAGES).map((c) => c.page);
    // Le scan partiel ne revisite pas la page restée ouverte.
    expect(partial).not.toContain(PAGE_OPEN);
    expect(partial).toContain(PAGE_RECOVERY);
    // Le premier passage constate les deux pages en échec et seulement elles.
    expect(first.filter((c) => !c.ok).map((c) => c.page)).toEqual([
      PAGE_RECOVERY,
      PAGE_OPEN,
    ]);
  });

  it('une page non vérifiée est acier, sans éclat ni preuve', () => {
    for (let page = 0; page < PAGES; page += 1) {
      const v = at(page, 0.01);
      expect(v.s).toBe(S.UNVERIFIED);
      expect(v.ev).toBe(0);
      expect(v.relief).toBe(0);
    }
  });

  it('cycle de l’incident : constat, prise en compte sans résolution, rétablissement confirmé par une nouvelle vérification, rechute', () => {
    const states = (u: number): number => at(PAGE_RECOVERY, u).s;
    expect(states(0.2)).toBe(S.FINDING);
    // La prise en compte ne résout rien : le fanion se dresse, la page reste ouverte.
    const ack = at(PAGE_RECOVERY, 0.5);
    expect(ack.s).toBe(S.ACK);
    expect(ack.flag).toBeGreaterThan(0.9);
    // Rétablie seulement par une vérification saine datée après la prise en compte.
    const sain = CHECKS.find(
      (c) => c.page === PAGE_RECOVERY && c.ok && c.t > 0.45
    );
    expect(sain).toBeDefined();
    expect(states((sain?.t ?? 0) - 0.02)).toBe(S.ACK);
    expect(states((sain?.t ?? 0) + 0.04)).toBe(S.RESOLVED);
    // Rechute : même page, même incident, nouvel échec.
    const fail = CHECKS.find(
      (c) => c.page === PAGE_RECOVERY && !c.ok && c.t > 0.7
    );
    expect(fail).toBeDefined();
    expect(states((fail?.t ?? 0) + 0.04)).toBe(S.REGRESSION);
  });

  it('le scan partiel ne clôt pas la page non revisitée : elle reste ouverte, sous une cage « non vérifié »', () => {
    expect(at(PAGE_OPEN, 0.3).s).toBe(S.FINDING);
    const late = at(PAGE_OPEN, 0.8);
    expect(late.s).toBe(S.OPEN_UNVERIFIED);
    expect(late.cage).toBeGreaterThan(0.9);
    expect(late.relief).toBe(1);
  });

  it('au repos, la synthèse est lisible : sept conformes, une rechute, une page ouverte non vérifiée', () => {
    const counts = new Map<number, number>();
    for (let page = 0; page < PAGES; page += 1) {
      const s = at(page, REST_U).s;
      counts.set(s, (counts.get(s) ?? 0) + 1);
    }
    expect(counts.get(S.OK)).toBe(7);
    expect(counts.get(S.REGRESSION)).toBe(1);
    expect(counts.get(S.OPEN_UNVERIFIED)).toBe(1);
  });

  it('en fin de cycle, tout est remis à zéro pour la reprise', () => {
    for (let page = 0; page < PAGES; page += 1) {
      const v = at(page, 0.999);
      expect(v.s).toBe(S.UNVERIFIED);
      expect(v.ev + v.flag + v.frame + v.cage).toBe(0);
    }
  });

  it('une seule alerte de notification pour le constat, jamais une rafale', () => {
    let peaks = 0;
    let previous = beaconAt(0);
    let rising = false;
    for (let i = 1; i <= 1000; i += 1) {
      const v = beaconAt(i / 1000);
      if (v > previous + 1e-9) rising = true;
      else if (v < previous - 1e-9 && rising) {
        peaks += 1;
        rising = false;
      }
      previous = v;
    }
    expect(peaks).toBe(1);
  });

  it('le portique reste dans ses rangées, et ne revisite que la rangée du fond pendant le scan partiel', () => {
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i <= 1000; i += 1) {
      const row = portalRow(i / 1000);
      min = Math.min(min, row);
      max = Math.max(max, row);
    }
    expect(min).toBeGreaterThanOrEqual(0);
    expect(max).toBeLessThanOrEqual(3);
    // Pendant le scan partiel (pages 0, 1, 2) le portique est sur la rangée du fond.
    for (const c of CHECKS.slice(PAGES))
      expect(portalRow(c.t)).toBeCloseTo(0, 6);
  });

  it('la sonde descend sur la page vérifiée et balaie du début à la fin de la vérification', () => {
    const out: ProbeView = { col: 0, down: 0, sweep: 0, page: 0 };
    for (const c of CHECKS) {
      probeAt(c.t, out);
      expect(out.page).toBe(c.page);
      expect(out.col).toBeCloseTo(c.page % COLS, 9);
      expect(out.down).toBeGreaterThan(0.99);
      expect(out.sweep).toBeGreaterThan(0.3);
      expect(out.sweep).toBeLessThan(0.7);
    }
    probeAt(0.001, out);
    expect(out.page).toBe(-1);
    expect(out.sweep).toBeLessThan(0);
  });

  it('la bande de sondes garde l’ordre des vérifications, dans sa capacité', () => {
    const list: number[] = [];
    expect(stripAt(0, list)).toBe(0);
    expect(stripAt(0.9, list)).toBe(CHECKS.length);
    expect(list.slice(0, 2)).toEqual([1, 1]);
    // Les deux échecs du premier passage s'y lisent à leur rang.
    expect(list[PAGE_RECOVERY]).toBe(0);
    expect(list[PAGE_OPEN]).toBe(0);
    expect(CHECKS.length).toBeLessThanOrEqual(STRIP);
    expect(stripAt(0.99, list)).toBe(0);
  });
});

describe('SiteGuardian : composition', () => {
  const frame = (
    compact: boolean,
    extra: Partial<SelFrame> = {}
  ): SelFrame => ({
    time: 3,
    focus: [0, 0, 0],
    compact,
    leave: 0,
    depart: 0,
    ...extra,
  });

  for (const compact of [false, true])
    it(`les poses sont finies, positives en taille et dans l'emprise${compact ? ' (cadre étroit)' : ''}`, () => {
      const scene = siteguardianScene(compact);
      const xf = newXf();
      for (const time of [0, 4, 9, 13, 17, 21, 24]) {
        for (const list of [scene.g, scene.a, scene.o])
          for (const place of list) {
            place(frame(compact, { time }), xf);
            for (const v of [xf.x, xf.y, xf.z, xf.sx, xf.sy, xf.sz])
              expect(Number.isFinite(v)).toBe(true);
            expect(xf.sx).toBeGreaterThan(0);
            expect(xf.sy).toBeGreaterThan(0);
            expect(xf.sz).toBeGreaterThan(0);
            expect(Math.abs(xf.x)).toBeLessThan(scene.extent.w);
            expect(Math.abs(xf.z)).toBeLessThan(scene.extent.w);
          }
      }
    });

  it('la scène est construite une fois par cadre et ne dépend d’aucune graine', () => {
    expect(siteguardianScene(false)).toBe(siteguardianScene(false));
    expect(siteguardianScene(true)).toBe(siteguardianScene(true));
    expect(siteguardianScene(false)).not.toBe(siteguardianScene(true));
  });

  it('le nombre de pièces reste dans la réserve existante de la chaîne : SiteGuardian ne fait pas grossir la matière', () => {
    for (const compact of [false, true]) {
      const sg = siteguardianScene(compact);
      const previous = [
        selectionScene(compact),
        galaxyScene(compact),
        magnotesScene(compact),
        aigenScene(compact),
        ludoraScene(compact, 0),
      ];
      for (const k of ['g', 'a', 'o'] as const)
        expect(sg[k].length).toBeLessThanOrEqual(
          Math.max(...previous.map((scene) => scene[k].length))
        );
    }
  });

  it('le laboratoire pilote le service du centre et la bande ; la démonstration reprend sans lui', () => {
    const scene = siteguardianScene(false);
    const xf = newXf();
    const strip = (diag: SelFrame['diag']): number[] => {
      const out: number[] = [];
      for (const place of scene.o) {
        place(frame(false, { diag, time: 0 }), xf);
        out.push(xf.tone);
      }
      return out;
    };
    const demo = strip(undefined);
    const lab = strip({
      s: 2,
      hist: Array.from({ length: 18 }, () => 0),
      active: true,
    });
    expect(lab).not.toEqual(demo);
  });
});
