import { afterEach, describe, expect, it, vi } from 'vitest';
import { readSettings } from './settings';

const DEFAULTS = { bg: true, mouse: true, ambiance: true };
const store = (value: string | null) =>
  vi.stubGlobal('localStorage', { getItem: () => value });

describe('réglages du visiteur', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('retient le décor coupé', () => {
    store('{"bg":false,"mouse":true,"ambiance":false}');
    expect(readSettings()).toEqual({ bg: false, mouse: true, ambiance: false });
  });

  it.each([null, 'null', '[]', '{', '{"bg":"non","autre":1}'])(
    'revient aux valeurs par défaut : %s',
    (value) => {
      store(value);
      expect(readSettings()).toEqual(DEFAULTS);
    }
  );

  it('se passe de stockage', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('refusé');
      },
    });
    expect(readSettings()).toEqual(DEFAULTS);
  });
});
