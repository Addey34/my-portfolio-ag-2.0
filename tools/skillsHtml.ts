import { SKILL_FAMILIES } from '../src/content/skills';
import { escape } from './catalogHtml';

/**
 * Familles de compétences de la section Stack, générées depuis
 * `src/content/skills.ts`. Le texte est déjà traduit (les nœuds insérés ici ne
 * repassent pas par la boucle `data-i18n`) et garde ses clés pour la bascule
 * de langue côté client.
 */
export function skillsHtml(translate: (key: string) => string): string {
  const ui = (key: string) =>
    `data-i18n="${escape(key)}">${escape(translate(key))}`;
  return SKILL_FAMILIES.map((family) => {
    const chips = family.skills
      .map((skill, index) => {
        const weight = index < family.primary ? ' data-weight="primary"' : '';
        const status = skill.exploring ? ' data-status="exploring"' : '';
        const note = skill.exploring
          ? `<span class="stack-node__note" ${ui('stack.exploring')}</span>`
          : '';
        return `<li class="stack-node" data-layer="${family.id}"${weight}${status}>${escape(skill.name)}${note}</li>`;
      })
      .join('');
    const proofs = family.proofs
      .map(
        (proof) => `<a href="#${escape(proof.id)}">${escape(proof.label)}</a>`
      )
      .join(', ');
    return `<li class="stack-family" data-layer="${family.id}" data-story-focus><h3 class="stack-family__name" ${ui('stack.part.' + family.id)}</h3><p class="stack-family__decision" ${ui('stack.family.' + family.id)}</p><ul class="stack-family__chips">${chips}</ul><p class="stack-family__proof"><span ${ui('stack.family.proof')}</span> ${proofs}</p></li>`;
  }).join('');
}
