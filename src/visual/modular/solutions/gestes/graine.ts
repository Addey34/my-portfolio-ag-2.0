/**
 * PORT-3D-SOLUTIONS-001-R10 — graine de la visite pour le choix des ouvrages de Solutions.
 *
 * Priorité : paramètre d'URL `?seed=N` (diagnostic, rejeu exact ; `seed=0` = constructions de
 * référence), puis graine mémorisée de la session, puis tirage unique en début de visite. Sous
 * automatisation (`navigator.webdriver`), la graine par défaut est 0 : les tests et les captures
 * restent reproductibles sans paramètre.
 */
const CLE = 'ag-solutions-seed';

const lire = (valeur: string | null): number | null => {
  if (valeur === null || valeur === '') return null;
  const n = Number(valeur);
  return Number.isInteger(n) && n >= 0 && n <= 0x7fffffff ? n : null;
};

let courante: number | null = null;

/** Graine de la visite, calculée une seule fois : aucun changement lors d'un défilement aller-retour. */
export function graineDeVisite(): number {
  if (courante !== null) return courante;
  // Hors navigateur (tests, rendu serveur) : références, pour des résultats reproductibles.
  if (typeof window === 'undefined') return 0;
  let n: number | null = null;
  try {
    if (typeof location !== 'undefined')
      n = lire(new URLSearchParams(location.search).get('seed'));
    if (n === null && typeof sessionStorage !== 'undefined')
      n = lire(sessionStorage.getItem(CLE));
  } catch {
    n = null;
  }
  if (n === null) {
    const robot =
      typeof navigator !== 'undefined' && navigator.webdriver === true;
    n = robot ? 0 : 1 + Math.floor(Math.random() * 0x7ffffffe);
  }
  try {
    if (typeof sessionStorage !== 'undefined')
      sessionStorage.setItem(CLE, String(n));
  } catch {
    /* stockage indisponible : la graine reste valable pour la page */
  }
  courante = n;
  return n;
}

/** Remplace la graine (tests, diagnostics). */
export function fixerGraine(n: number | null): void {
  courante = n;
}
