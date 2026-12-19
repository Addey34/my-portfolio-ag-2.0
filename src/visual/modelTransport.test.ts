import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { afterEach, expect, it, vi } from 'vitest';
import { readModel } from './modelTransport';

const original = '/models/solutions_monolith.glb';
const packed = '/assets/version/models/solutions_monolith.glb.gz';
vi.mock('virtual:packed-models', () => ({
  default: {
    '/models/solutions_monolith.glb':
      '/assets/version/models/solutions_monolith.glb.gz',
  },
}));
afterEach(() => vi.unstubAllGlobals());
const source = readFileSync('public' + original);

it.each([source, gzipSync(source)])(
  'accepte les octets déjà décodés par HTTP et une enveloppe gzip résiduelle',
  async (body) => {
    const fetcher = vi.fn(
      async () =>
        new Response(new Uint8Array(body), {
          headers: { 'Content-Encoding': 'gzip' },
        })
    );
    vi.stubGlobal('fetch', fetcher);
    expect(
      Buffer.from(
        await readModel(original, new AbortController().signal)
      ).equals(source)
    ).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(1);
  }
);

it('restitue les octets du monolithe à partir du seul transfert versionné', async () => {
  const fetcher = vi.fn(
    async () => new Response(new Uint8Array(gzipSync(source)))
  );
  vi.stubGlobal('fetch', fetcher);
  const { signal } = new AbortController();
  expect(Buffer.from(await readModel(original, signal)).equals(source)).toBe(
    true
  );
  expect(fetcher.mock.calls).toEqual([[packed, { signal }]]);
});

it.each([
  new Response(null, { status: 404 }),
  new Response('invalide'),
  new Response(new Uint8Array(gzipSync('abc'))),
])(
  'reprend le chemin public en cas de réponse versionnée inutilisable',
  async (first) => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(first)
      .mockResolvedValueOnce(new Response(new Uint8Array(source)));
    vi.stubGlobal('fetch', fetcher);
    const { signal } = new AbortController();
    expect(Buffer.from(await readModel(original, signal)).equals(source)).toBe(
      true
    );
    expect(fetcher.mock.calls).toEqual([
      [packed, { signal }],
      [original, { signal }],
    ]);
  }
);

it('respecte l’annulation sans lancer un deuxième transfert', async () => {
  const controller = new AbortController();
  const fetcher = vi.fn(async () => {
    controller.abort();
    throw controller.signal.reason;
  });
  vi.stubGlobal('fetch', fetcher);
  await expect(readModel(original, controller.signal)).rejects.toMatchObject({
    name: 'AbortError',
  });
  expect(fetcher).toHaveBeenCalledTimes(1);
});
