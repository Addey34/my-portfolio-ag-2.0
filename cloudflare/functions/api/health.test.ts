import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error module JavaScript de la fonction Pages, sans déclaration de types
import { handleHealth } from './health.js';

type Send = (url: string, init: RequestInit) => Promise<Response>;
interface Store {
  match: (key: string) => Promise<Response | undefined>;
  put: (key: string, value: Response) => Promise<void>;
}
type Handle = (
  request: Request,
  env: object,
  cache: Store,
  send?: Send
) => Promise<Response>;
const handle = handleHealth as Handle;

const url = 'https://www.adrianguichard.dev/api/health';
const env = { BREVO_API_KEY: 'cle-test' };

function store(): Store & { kept: Map<string, Response> } {
  const kept = new Map<string, Response>();
  return {
    kept,
    match: async (key) => kept.get(key)?.clone(),
    put: async (key, value) => void kept.set(key, value),
  };
}

function brevo(status = 201, result: object = { messageId: '<essai@brevo>' }) {
  const calls: { url: string; init: RequestInit }[] = [];
  const send: Send = async (address, init) => {
    calls.push({ url: address, init });
    return new Response(JSON.stringify(result), { status });
  };
  return { calls, send };
}

describe('fonction Pages /api/health', () => {
  beforeEach(() => void vi.spyOn(console, 'error').mockReturnValue());
  afterEach(() => void vi.restoreAllMocks());

  it('fait valider un envoi d’essai, jamais expédié, sans rien divulguer', async () => {
    const api = brevo();
    const answer = await handle(new Request(url), env, store(), api.send);
    expect(answer.status).toBe(200);
    expect(await answer.text()).toBe('{"ready":true}');
    expect(api.calls).toHaveLength(1);
    const [call] = api.calls;
    expect(call.url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(call.init.method).toBe('POST');
    expect(call.init.headers).toMatchObject({ 'api-key': 'cle-test' });
    expect(JSON.parse(call.init.body as string)).toMatchObject({
      headers: { 'X-Sib-Sandbox': 'drop' },
      to: [{ email: 'contact@adrianguichard.dev' }],
    });
  });

  it('garde la réponse une heure, même si l’adresse change de paramètres', async () => {
    const api = brevo();
    const cache = store();
    for (const query of ['', '?a=1', '?b=2'])
      expect(
        (await handle(new Request(url + query), env, cache, api.send)).status
      ).toBe(200);
    expect(api.calls).toHaveLength(1);
    expect(cache.kept.get(url)?.headers.get('Cache-Control')).toBe(
      'public, max-age=3600'
    );
  });

  it('signale une clé refusée ou un service muet, sans le retenir longtemps', async () => {
    const silent: Send = () => Promise.reject(new Error('muet'));
    const refused = { message: 'Access denied for resource' };
    for (const send of [
      brevo(403, refused).send,
      brevo(500).send,
      brevo(200, {}).send,
      silent,
    ]) {
      const answer = await handle(new Request(url), env, store(), send);
      expect(answer.status).toBe(503);
      expect(answer.headers.get('Cache-Control')).toBe('public, max-age=60');
      expect(await answer.json()).toEqual({ ready: false });
    }
  });

  it('refuse les autres méthodes et une clé absente sans appeler Brevo', async () => {
    const api = brevo();
    const post = new Request(url, { method: 'POST' });
    expect((await handle(post, env, store(), api.send)).status).toBe(405);
    expect((await handle(new Request(url), {}, store(), api.send)).status).toBe(
      503
    );
    expect(api.calls).toHaveLength(0);
  });
});
