import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  CLOCK_CELLS,
  CLOCK_COLS,
  CLOCK_ROWS,
  DIGIT_COLUMNS,
  cellIndex,
  cellTransit,
  colonLevel,
  cursorProgress,
  digitPattern,
  flipProgress,
  parseClockOverride,
  previousMinute,
  readClock,
  CLOCK_CUBES,
  CURSOR_SPAN,
  railLevel,
} from './clockLayout';

const lit = (cells: boolean[]): number => cells.filter(Boolean).length;

describe("horloge modulaire de l'Approche", () => {
  it('compte 85 cellules de 17 colonnes sur 5 rangées', () => {
    expect(CLOCK_COLS * CLOCK_ROWS).toBe(85);
    expect(CLOCK_CELLS).toBe(85);
  });

  it('dessine HH:MM avec la police 3 × 5 sur les colonnes prévues', () => {
    // « 8 » : 13 cases ; « 1 » : 8 cases ; « 0 » : 12 cases.
    expect(lit(digitPattern(18, 10))).toBe(8 + 13 + 8 + 12);
    const cells = digitPattern(10, 9);
    // Le « 1 » a sa base pleine (rangée 0 de la colonne 0 à 2).
    for (let c = 0; c < 3; c += 1)
      expect(cells[cellIndex(DIGIT_COLUMNS[0] + c, 0)]).toBe(true);
    // Aucune case dans les colonnes d'espacement ni dans celle du séparateur.
    for (const col of [3, 7, 8, 9, 13]) {
      for (let row = 0; row < CLOCK_ROWS; row += 1)
        expect(cells[cellIndex(col, row)]).toBe(false);
    }
  });

  it('retient la minute précédente avec retenue', () => {
    expect(previousMinute(10, 9)).toEqual({ hours: 10, minutes: 8 });
    expect(previousMinute(10, 0)).toEqual({ hours: 9, minutes: 59 });
    expect(previousMinute(0, 0)).toEqual({ hours: 23, minutes: 59 });
  });

  it("lit l'heure imposée dans l'URL et refuse le reste", () => {
    expect(parseClockOverride('?heure=10:09')).toEqual({
      hours: 10,
      minutes: 9,
      seconds: null,
    });
    expect(parseClockOverride('?heure=7:05:30')).toEqual({
      hours: 7,
      minutes: 5,
      seconds: 30,
    });
    expect(parseClockOverride('?heure=7:05:75')).toBeNull();
    expect(parseClockOverride('?heure=25:00')).toBeNull();
    expect(parseClockOverride('?heure=10h09')).toBeNull();
    expect(parseClockOverride('')).toBeNull();
  });

  it("garde les secondes réelles quand l'heure est imposée", () => {
    const now = new Date(2026, 0, 1, 14, 33, 12, 500);
    expect(readClock(now, { hours: 10, minutes: 9, seconds: null })).toEqual({
      hours: 10,
      minutes: 9,
      seconds: 12.5,
      previous: { hours: 10, minutes: 8 },
    });
    // Secondes imposées : décalées de 0,3 s pour que le séparateur soit allumé.
    expect(
      readClock(now, { hours: 10, minutes: 9, seconds: 30 }).seconds
    ).toBeCloseTo(30.3, 6);
    expect(readClock(now, null).hours).toBe(14);
  });

  it('bascule les cubes en vague de la gauche vers la droite à chaque minute', () => {
    expect(flipProgress(0, 0)).toBe(0);
    expect(flipProgress(0.2, 0)).toBeGreaterThan(flipProgress(0.2, 16));
    for (let col = 0; col < CLOCK_COLS; col += 1)
      expect(flipProgress(2, col)).toBe(1);
  });

  it('fait battre le séparateur une fois par seconde', () => {
    expect(colonLevel(3.0)).toBe(0);
    expect(colonLevel(3.3)).toBeCloseTo(1, 6);
    expect(colonLevel(3.9)).toBeLessThan(0.01);
  });

  it('ne compte que des cubes fonctionnels : 85 de grille, 17 de rail, 1 curseur', () => {
    expect(CLOCK_CUBES).toBe(85 + 17 + 1);
    expect(CURSOR_SPAN).toBe(16);
  });

  it('remplit le rail au passage du curseur et le vide au retour', () => {
    // Début de minute : seul le premier cube est amorcé ; fin : tout le rail est plein.
    expect(railLevel(0, 0)).toBeGreaterThan(0.4);
    expect(railLevel(0, 5)).toBe(0);
    for (let col = 0; col <= CURSOR_SPAN; col += 1)
      expect(railLevel(CURSOR_SPAN, col)).toBeGreaterThan(0.4);
    expect(railLevel(CURSOR_SPAN, CURSOR_SPAN - 1)).toBe(1);
    // Monotone : un cube plus à droite ne s'allume jamais avant celui de gauche.
    for (let col = 1; col <= CURSOR_SPAN; col += 1)
      expect(railLevel(8.3, col)).toBeLessThanOrEqual(railLevel(8.3, col - 1));
  });

  it("avance le curseur d'un cran par seconde puis le ramène à la minute", () => {
    expect(cursorProgress(1.5)).toBeCloseTo(1 / 59, 6);
    expect(cursorProgress(59.9)).toBeCloseTo(1, 6);
    expect(cursorProgress(10.5)).toBeGreaterThan(cursorProgress(5.5));
    // Il ne dépasse jamais le rail et revient en début de minute.
    for (let s = 0; s < 60; s += 0.05) {
      const p = cursorProgress(s);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(1);
    }
    expect(cursorProgress(0.7)).toBeCloseTo(0, 6);
    expect(cursorProgress(0.05)).toBeGreaterThan(0.9);
  });

  it('calendrier des cubes : continu, borné, du Hero à la Stack', () => {
    // Segment 0 : rien avant, tout arrivé et allumé à la fin.
    expect(cellTransit(0, 0, 0, 0, 0).raw).toBe(0);
    for (const col of [0, 0.5, 1]) {
      const end = cellTransit(0, 1, col, 1, 1);
      expect(end.raw).toBe(1);
      expect(end.scrollLit).toBe(1);
    }
    // Segment 1 : au début l'afficheur est allumé et en place, à la fin tout est parti.
    expect(cellTransit(1, 0, 0, 0, 0).scrollLit).toBe(1);
    expect(cellTransit(1, 0, 1, 1, 1).raw).toBe(0);
    expect(cellTransit(1, 1, 1, 1, 1).raw).toBe(1);
    // L'allumage suit une vague : la colonne de gauche s'allume avant celle de droite.
    expect(cellTransit(0, 0.75, 0, 0.5, 0).scrollLit).toBeGreaterThan(
      cellTransit(0, 0.75, 1, 0.5, 0).scrollLit
    );
    // Monotone en t.
    let previous = -1;
    for (let t = 0; t <= 1; t += 0.02) {
      const raw = cellTransit(0, t, 0.4, 0.4, 0.5).raw;
      expect(raw).toBeGreaterThanOrEqual(previous);
      previous = raw;
    }
  });
});

describe("horloge : changement d'heure, minuit et reprise", () => {
  const previousZone = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = 'Europe/Paris';
  });
  afterAll(() => {
    if (previousZone === undefined) delete process.env.TZ;
    else process.env.TZ = previousZone;
  });

  it("passage à l'heure d'été : 01:59 puis 03:00, la minute précédente est réelle", () => {
    const before = readClock(new Date('2026-03-29T00:59:30Z'), null);
    expect([before.hours, before.minutes]).toEqual([1, 59]);
    const after = readClock(new Date('2026-03-29T01:00:00Z'), null);
    expect([after.hours, after.minutes]).toEqual([3, 0]);
    expect(after.previous).toEqual({ hours: 1, minutes: 59 });
    expect(after.seconds).toBeCloseTo(0, 6);
  });

  it("retour à l'heure d'hiver : 02:59 (été) puis 02:00 (hiver)", () => {
    const before = readClock(new Date('2026-10-25T00:59:30Z'), null);
    expect([before.hours, before.minutes]).toEqual([2, 59]);
    const after = readClock(new Date('2026-10-25T01:00:00Z'), null);
    expect([after.hours, after.minutes]).toEqual([2, 0]);
    expect(after.previous).toEqual({ hours: 2, minutes: 59 });
  });

  it('minuit et jour de l’an : 23:59 puis 00:00', () => {
    const midnight = readClock(new Date('2025-12-31T23:00:00Z'), null);
    expect([midnight.hours, midnight.minutes]).toEqual([0, 0]);
    expect(midnight.previous).toEqual({ hours: 23, minutes: 59 });
    expect(lit(digitPattern(0, 0))).toBe(12 + 12 + 12 + 12);
    expect(lit(digitPattern(23, 59))).toBe(11 + 11 + 12 + 11);
  });

  it('heure imposée : la minute précédente suit la retenue, sans fuseau', () => {
    const fixed = readClock(new Date(0), { hours: 0, minutes: 0, seconds: 5 });
    expect(fixed.previous).toEqual({ hours: 23, minutes: 59 });
    expect(fixed.seconds).toBeCloseTo(5.3, 6);
  });

  it("reprise après inactivité : l'affichage ne dépend que de l'instant lu", () => {
    const first = readClock(new Date('2026-06-01T10:09:30Z'), null);
    const resumed = readClock(new Date('2026-06-01T10:46:12.500Z'), null);
    expect(resumed.hours * 60 + resumed.minutes).toBe(
      first.hours * 60 + first.minutes + 37
    );
    expect(resumed.seconds).toBeCloseTo(12.5, 6);
    // Le curseur reprend à sa place exacte, sans retard accumulé.
    expect(cursorProgress(resumed.seconds)).toBeGreaterThan(
      cursorProgress(first.seconds) * 0 + 0.15
    );
    expect(cursorProgress(resumed.seconds)).toBeLessThan(0.25);
  });
});
