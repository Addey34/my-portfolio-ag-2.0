// Fonction Cloudflare Pages de GET /api/health : la clé d'envoi du formulaire
// est-elle encore acceptée ? Brevo désactive une clé après 90 jours sans appel
// réussi ; .github/workflows/contact-key.yml pose la question chaque semaine, ce
// qui la garde active et prévient si elle ne l'est plus. Aucun courriel envoyé.
const endpoint = 'https://api.brevo.com/v3/account';

function finish(status, seconds = 0) {
  return new Response(JSON.stringify({ ready: status === 200 }), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': seconds ? `public, max-age=${seconds}` : 'no-store',
    },
  });
}

async function accepted(key, send) {
  try {
    const response = await send(endpoint, {
      headers: { 'api-key': key, Accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/** Réponse gardée une heure (une minute en cas d'échec) : Brevo n'est pas appelé
    à chaque visite, quels que soient les paramètres ajoutés à l'adresse. */
export async function handleHealth(request, env, cache, send = fetch) {
  if (request.method !== 'GET') return finish(405);
  if (!env?.BREVO_API_KEY) return finish(503);
  const { origin, pathname } = new URL(request.url);
  const known = await cache.match(origin + pathname);
  if (known) return known;
  const ready = await accepted(env.BREVO_API_KEY, send);
  const answer = ready ? finish(200, 3600) : finish(503, 60);
  await cache.put(origin + pathname, answer.clone());
  return answer;
}

export const onRequest = ({ request, env }) =>
  handleHealth(request, env, caches.default);
