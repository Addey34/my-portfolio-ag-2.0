import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error module JavaScript de la fonction Pages, sans déclaration de types
import { handleContact } from './contact.js';

type Send = (url: string, init: RequestInit) => Promise<Response>;
type Handle = (request: Request, env: object, send?: Send) => Promise<Response>;
const handle = handleContact as Handle;

const payload = {
  name: '  Émilie  ',
  email: 'emilie@example.invalid',
  subject: 'Projet',
  message: '  Bonjour\nÀ bientôt  ',
};
let ipCounter = 0;

function post(
  body: unknown = payload,
  headers: Record<string, string> = {},
  url = 'https://www.adrianguichard.dev/api/contact'
): Request {
  return new Request(url, {
    method: 'POST',
    headers: {
      Origin: 'https://www.adrianguichard.dev',
      'Content-Type': 'application/json',
      'CF-Connecting-IP': '203.0.113.' + ++ipCounter,
      ...headers,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function brevo(status = 201, result: unknown = { messageId: '<id@brevo>' }) {
  const calls: { url: string; init: RequestInit }[] = [];
  const send: Send = async (url, init) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(result), { status });
  };
  return { calls, send };
}

async function sent(response: Response) {
  return { status: response.status, body: await response.json() };
}

describe('fonction Pages /api/contact', () => {
  beforeEach(() => void vi.spyOn(console, 'error').mockReturnValue());
  afterEach(() => void vi.restoreAllMocks());

  it('envoie un courriel texte par Brevo, réponse au visiteur', async () => {
    const api = brevo();
    const result = await sent(
      await handle(post(), { BREVO_API_KEY: 'cle-test' }, api.send)
    );
    expect(result).toEqual({ status: 200, body: { sent: true } });
    expect(api.calls).toHaveLength(1);
    const { url, init } = api.calls[0];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect((init.headers as Record<string, string>)['api-key']).toBe(
      'cle-test'
    );
    // Égalité stricte : un vrai message ne part jamais en mode essai.
    expect(JSON.parse(init.body as string)).toEqual({
      sender: { name: 'Portfolio', email: 'contact@adrianguichard.dev' },
      to: [{ email: 'contact@adrianguichard.dev' }],
      replyTo: { email: 'emilie@example.invalid' },
      subject: '[Portfolio] Projet — Émilie',
      textContent:
        'Nom : Émilie\nEmail : emilie@example.invalid\n\nBonjour\nÀ bientôt',
    });
  });

  it('refuse sans envoyer : méthode, origine, type, taille, champs', async () => {
    const api = brevo();
    const env = { BREVO_API_KEY: 'cle-test' };
    const get = new Request('https://www.adrianguichard.dev/api/contact');
    expect((await handle(get, env, api.send)).status).toBe(405);
    expect(
      (
        await handle(
          post(payload, { Origin: 'https://evil.example' }),
          env,
          api.send
        )
      ).status
    ).toBe(403);
    expect(
      (
        await handle(
          post(payload, { 'Content-Type': 'text/plain' }),
          env,
          api.send
        )
      ).status
    ).toBe(415);
    expect(
      (
        await handle(
          post({ ...payload, message: 'x'.repeat(40000) }),
          env,
          api.send
        )
      ).status
    ).toBe(413);
    expect((await handle(post('{'), env, api.send)).status).toBe(400);
    expect(
      (
        await handle(
          post({ ...payload, email: 'pas-un-courriel' }),
          env,
          api.send
        )
      ).status
    ).toBe(400);
    expect(
      (
        await handle(
          post({ ...payload, subject: 'a\nBcc: x@y.z' }),
          env,
          api.send
        )
      ).status
    ).toBe(400);
    expect(api.calls).toHaveLength(0);
  });

  it('accepte une prévisualisation Pages depuis sa propre origine seulement', async () => {
    const api = brevo();
    const env = { BREVO_API_KEY: 'cle-test' };
    const preview = 'https://8408ff57.portfolio-4co.pages.dev';
    const own = post(payload, { Origin: preview }, preview + '/api/contact');
    expect((await handle(own, env, api.send)).status).toBe(200);
    const foreign = post(
      payload,
      { Origin: 'https://autre.portfolio-4co.pages.dev' },
      preview + '/api/contact'
    );
    expect((await handle(foreign, env, api.send)).status).toBe(403);
  });

  it('limite à cinq demandes par minute et par adresse IP', async () => {
    const api = brevo();
    const env = { BREVO_API_KEY: 'cle-test' };
    const codes = [];
    for (let i = 0; i < 6; i++)
      codes.push(
        (
          await handle(
            post(payload, { 'CF-Connecting-IP': '198.51.100.7' }),
            env,
            api.send
          )
        ).status
      );
    expect(codes).toEqual([200, 200, 200, 200, 200, 429]);
  });

  it('renvoie 503 sans clé, sur refus de Brevo ou panne réseau', async () => {
    expect((await handle(post(), {}, brevo().send)).status).toBe(503);
    const refused = brevo(401, { code: 'unauthorized' });
    expect(
      (await handle(post(), { BREVO_API_KEY: 'x' }, refused.send)).status
    ).toBe(503);
    const down: Send = async () => {
      throw new TypeError('réseau');
    };
    expect(
      await sent(await handle(post(), { BREVO_API_KEY: 'x' }, down))
    ).toEqual({
      status: 503,
      body: { sent: false },
    });
  });

  it('garde le motif d’un refus pour les journaux, sans clé ni visiteur', async () => {
    const refused = brevo(401, { message: 'unrecognised IP address' });
    const answer = await handle(
      post(),
      { BREVO_API_KEY: 'cle-test' },
      refused.send
    );
    expect(await sent(answer)).toEqual({ status: 503, body: { sent: false } });
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(logged).toContain('unrecognised IP address');
    expect(logged).toContain('401');
    expect(logged).not.toMatch(/cle-test|emilie|Bonjour/i);
  });
});
