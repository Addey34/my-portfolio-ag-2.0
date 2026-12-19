import { describe, expect, it } from 'vitest';
import { readFoundationMode } from './foundationBoot';
import {
  CAMERA_RAIL,
  MAX_WIDTH_DESKTOP,
  OBJECTS,
  SIGNAL_PROFILES,
  TARGET_SIZE_DESKTOP,
  TARGET_SIZE_MOBILE,
} from './foundationData';

const SCENES = [
  'identity',
  'stack',
  'solutions',
  'selection',
  'galaxy',
  'ludora',
  'magnotes',
  'studies',
  'contact',
] as const;

describe('mode des fondations', () => {
  it('porte le Hero modulaire par défaut : il vit dans le studio de la fondation A', () => {
    expect(readFoundationMode('')).toBe('a');
    expect(readFoundationMode('?autre=1')).toBe('a');
  });

  it("reste inerte dans le parcours historique sans paramètre d'exploration", () => {
    expect(readFoundationMode('?parcours=historique')).toBeNull();
    expect(readFoundationMode('?parcours=classique&autre=1')).toBeNull();
  });

  it('accepte A, B, C sans tenir compte de la casse', () => {
    expect(readFoundationMode('?fondation=A')).toBe('a');
    expect(readFoundationMode('?fondation=b')).toBe('b');
    expect(readFoundationMode('?fondation=C')).toBe('c');
  });

  it('retombe sur FINAL pour toute autre valeur', () => {
    expect(readFoundationMode('?fondation=final')).toBe('final');
    expect(readFoundationMode('?fondation=zzz')).toBe('final');
  });
});

describe('tables de composition', () => {
  it('couvrent les neuf scènes', () => {
    for (const scene of SCENES) {
      expect(OBJECTS[scene].top).toBeGreaterThan(OBJECTS[scene].bottom);
      expect(TARGET_SIZE_DESKTOP[scene]).toBeGreaterThan(0);
      expect(TARGET_SIZE_MOBILE[scene]).toBeGreaterThan(0);
      expect(MAX_WIDTH_DESKTOP[scene]).toBeGreaterThan(0);
      expect(CAMERA_RAIL[scene]).toBeDefined();
      expect(SIGNAL_PROFILES[scene]).toBeDefined();
    }
  });

  it('gardent des amplitudes de caméra légères', () => {
    for (const scene of SCENES) {
      const pose = CAMERA_RAIL[scene];
      expect(Math.abs(pose.azimuth) + Math.abs(pose.sweep)).toBeLessThanOrEqual(
        14
      );
      expect(pose.elevation).toBeGreaterThan(0);
      expect(pose.elevation).toBeLessThanOrEqual(10);
      expect(Math.abs(pose.dolly)).toBeLessThanOrEqual(1);
    }
  });
});
