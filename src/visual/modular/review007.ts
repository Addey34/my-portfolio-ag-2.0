import { aigenScene as baseAigen } from './aigen/scene';
import { aigenAtelier007 } from './aigen/atelier007';
import { siteguardianScene as baseGuardian } from './siteguardian/scene';
import { guardianAtelier007 } from './siteguardian/atelier007';
import { contactScene as baseContact } from './contact/scene';
import { contactAtelier007 } from './contact/atelier007';

/** Les prototypes 007 ne sont jamais actifs dans un build de production. */
export function readReview007(search: string, dev: boolean): boolean {
  return dev && new URLSearchParams(search).get('atelier007') === '1';
}

const review =
  import.meta.env.DEV &&
  typeof window !== 'undefined' &&
  readReview007(window.location.search, true);

// Choix immuable pendant la visite : les caches de raccord ne changent
// pas d'identité en cours de défilement. Le parcours normal reste intact.
export const aigenScene = review ? aigenAtelier007 : baseAigen;
export const siteguardianScene = review ? guardianAtelier007 : baseGuardian;
export const contactScene = review ? contactAtelier007 : baseContact;

/** En revue, la capacité du pool ne doit jamais devenir inférieure à la base. */
export function review007Demand(fin: 'g' | 'a' | 'o'): number {
  if (!review) return 0;
  return Math.max(
    ...[false, true].flatMap((compact) => [
      aigenScene(compact)[fin].length,
      siteguardianScene(compact)[fin].length,
      contactScene(compact)[fin].length,
    ])
  );
}
