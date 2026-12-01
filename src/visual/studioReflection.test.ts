import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { readStudioReflection } from './studioReflection';

afterEach(() => vi.unstubAllGlobals());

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
