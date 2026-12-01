import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { readStudioReflection, studioTransferFits } from './studioReflection';

afterEach(() => vi.unstubAllGlobals());

it('utilise le débit du module reçu et tolère les lectures en cache', () => {
  expect(studioTransferFits({ duration: 531, transferSize: 58940 })).toBe(
    false
  );
  expect(studioTransferFits({ duration: 12, transferSize: 58940 })).toBe(true);
  expect(studioTransferFits({ duration: 15, transferSize: 0 })).toBe(true);
  expect(studioTransferFits()).toBe(true);
});

it('décode le studio RGBA16F livré et transmet le signal d’annulation', async () => {
  const asset = readFileSync('src/assets/studio-cubeuv.bin');
  const fetchAtlas = vi.fn(async () => new Response(new Uint8Array(asset)));
  vi.stubGlobal('fetch', fetchAtlas);
  const { signal } = new AbortController();
  const pixels = await readStudioReflection(signal);
  expect(fetchAtlas).toHaveBeenCalledWith(expect.any(String), {
    signal,
    priority: 'low',
  });
  expect(pixels).toHaveLength(384 * 512 * 4);
  expect(pixels?.some((value) => value > 0)).toBe(true);
});

it('laisse le générateur du studio disponible quand le flux est invalide', async () => {
  vi.stubGlobal('fetch', async () => new Response('atlas tronqué'));
  expect(
    await readStudioReflection(new AbortController().signal)
  ).toBeUndefined();
});
