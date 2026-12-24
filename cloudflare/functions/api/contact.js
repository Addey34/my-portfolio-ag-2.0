// Fonction Cloudflare Pages de POST /api/contact : mêmes règles que la fonction
// Firebase (functions/mail.js), envoi par l'API transactionnelle de Brevo.
// Secret requis côté Cloudflare : BREVO_API_KEY (jamais dans le dépôt).
import {
  mailbox,
  maxBytes,
  messageFor,
  origins,
} from '../../../functions/mail.js';

const endpoint = 'https://api.brevo.com/v3/smtp/email';
// Déploiements de prévisualisation du projet Pages, testés depuis leur propre origine.
const previewHost = /^[a-z0-9-]+\.portfolio-4co\.pages\.dev$/;
// Limite par isolat, sans enregistrer le contenu des messages.
const attempts = new Map();

function finish(status) {
  return new Response(JSON.stringify({ sent: status === 200 }), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

function allowed(request) {
  const origin = request.headers.get('Origin');
  if (origins.has(origin)) return true;
  const own = new URL(request.url);
  return origin === own.origin && previewHost.test(own.hostname);
}

async function readJson(request) {
  if (Number(request.headers.get('Content-Length')) > maxBytes) return 413;
  const text = await request.text();
  if (new TextEncoder().encode(text).length > maxBytes) return 413;
  try {
    return { data: JSON.parse(text) };
  } catch {
    return 400;
  }
}

function limited(ip, now) {
  for (const [key, entry] of attempts)
    if (entry.until <= now) attempts.delete(key);
  const entry = attempts.get(ip) || { count: 0, until: now + 60000 };
  if (entry.count >= 5 || attempts.size >= 1000) return true;
  entry.count++;
  attempts.set(ip, entry);
  return false;
}

/**
 * Confie le courriel à Brevo ; vrai s'il l'accepte. Avec `trial`, Brevo valide
 * la demande comme une vraie, puis la jette sans l'expédier. Le motif d'un refus
 * ne va que dans les journaux de Cloudflare, jamais au visiteur.
 */
export async function deliver(mail, key, send, trial = false) {
  try {
    const response = await send(endpoint, {
      method: 'POST',
      headers: {
        'api-key': key,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: 'Portfolio', email: mail.from },
        to: [{ email: mail.to }],
        replyTo: { email: mail.replyTo },
        subject: mail.subject,
        textContent: mail.text,
        headers: trial ? { 'X-Sib-Sandbox': 'drop' } : undefined,
      }),
      signal: AbortSignal.timeout(10000),
    });
    const result = await response.json().catch(() => null);
    if (response.ok && typeof result?.messageId === 'string') return true;
    console.error('Envoi refusé par Brevo :', response.status, result?.message);
  } catch (error) {
    console.error('Brevo ne répond pas :', error);
  }
  return false;
}

export async function handleContact(request, env, send = fetch) {
  if (request.method !== 'POST') return finish(405);
  if (!allowed(request)) return finish(403);
  if (
    !/^application\/json(?:;|$)/i.test(
      request.headers.get('Content-Type') || ''
    )
  )
    return finish(415);
  const body = await readJson(request);
  if (typeof body === 'number') return finish(body);
  const mail = messageFor(body.data);
  if (!mail) return finish(400);
  const ip = request.headers.get('CF-Connecting-IP') || 'inconnu';
  if (limited(ip, Date.now())) return finish(429);
  const key = env?.BREVO_API_KEY;
  if (!key || mail.to !== mailbox) return finish(503);
  return finish((await deliver(mail, key, send)) ? 200 : 503);
}

export const onRequest = ({ request, env }) => handleContact(request, env);
