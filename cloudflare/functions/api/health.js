// Fonction Cloudflare Pages de GET /api/health : le formulaire peut-il encore
// envoyer ? Un envoi d'essai suit le même chemin que lui ; Brevo le valide, puis
// le jette. Brevo désactive une clé après 90 jours sans appel réussi :
// .github/workflows/contact-key.yml pose la question chaque semaine, ce qui la
// garde active et prévient si elle ne l'est plus.
import { mailbox } from '../../../functions/mail.js';
import { deliver } from './contact.js';

/** Jamais expédié ; le texte l'explique si Brevo le laissait passer. */
const trial = {
  from: mailbox,
  to: mailbox,
  replyTo: mailbox,
  subject: '[Portfolio] Essai automatique du formulaire',
  text: 'Cet essai aurait dû rester chez Brevo. Il n’y a rien à faire.',
};

function finish(status, seconds = 0) {
  return new Response(JSON.stringify({ ready: status === 200 }), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': seconds ? `public, max-age=${seconds}` : 'no-store',
    },
  });
}

/** Réponse gardée une heure (une minute en cas d'échec) : Brevo n'est pas appelé
    à chaque visite, quels que soient les paramètres ajoutés à l'adresse. */
export async function handleHealth(request, env, cache, send = fetch) {
  if (request.method !== 'GET') return finish(405);
  if (!env?.BREVO_API_KEY) return finish(503);
  const { origin, pathname } = new URL(request.url);
  const known = await cache.match(origin + pathname);
  if (known) return known;
  const ready = await deliver(trial, env.BREVO_API_KEY, send, true);
  const answer = ready ? finish(200, 3600) : finish(503, 60);
  await cache.put(origin + pathname, answer.clone());
  return answer;
}

export const onRequest = ({ request, env }) =>
  handleHealth(request, env, caches.default);
