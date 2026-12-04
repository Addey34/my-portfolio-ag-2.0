import { PROJECTS } from '@/content/projects';
import { CONTACT_EMAIL } from '@/content/contact';
import { onLocaleChange, t } from '@/i18n';

/** Une lecture transversale des preuves, sans cacher ni réordonner les familles. */
export function initFolio(): void {
  const lens = document.querySelector<HTMLElement>('.stack-lens');
  const controls = lens?.querySelector('.stack-lens__controls');
  const status = lens?.querySelector('.stack-lens__status');
  const families = Array.from(
    document.querySelectorAll<HTMLElement>('.stack-family')
  );
  let selected = '';
  const buttons = new Map<string, HTMLButtonElement>();
  const updateLens = (): void => {
    let count = 0;
    families.forEach((family) => {
      const matches =
        !selected ||
        !!family.querySelector(`.stack-family__proof a[href="#${selected}"]`);
      family.dataset.lensMatch = String(matches);
      if (matches) count++;
    });
    buttons.forEach((button, id) => {
      button.setAttribute('aria-pressed', String(id === selected));
      if (!id) button.textContent = t('folio.stack.all');
    });
    if (status)
      status.textContent = selected
        ? `${count} ${t('folio.stack.status')} ${PROJECTS.find((project) => project.id === selected)?.name ?? ''}.`
        : t('folio.stack.complete');
  };
  if (lens && controls) {
    controls
      .querySelectorAll<HTMLButtonElement>('[data-lens]')
      .forEach((button) => {
        const id = button.dataset.lens!;
        button.disabled = false;
        button.addEventListener('click', () => {
          selected = id;
          updateLens();
        });
        buttons.set(id, button);
      });
    status?.removeAttribute('data-i18n');
    updateLens();
  }

  // Le bon choisi devient un contexte explicite et réversible de la lettre.
  const context = document.querySelector<HTMLElement>('.contact__context');
  const service = document.querySelector<HTMLElement>('[data-contact-service]');
  const form = document.querySelector<HTMLFormElement>('#contact-form');
  const mailLinks = document.querySelectorAll<HTMLAnchorElement>(
    '[data-contact-primary], [data-contact-email]'
  );
  let source: HTMLElement | null = null;
  const updateService = (): void => {
    const title = source?.querySelector('h3')?.textContent?.trim() ?? '';
    if (context) context.hidden = !title;
    if (service) service.textContent = title;
    if (form) form.dataset.serviceTitle = title;
    const subject = title
      ? `?subject=${encodeURIComponent(`${t('contact.subject.mission')} / ${title}`)}`
      : '';
    mailLinks.forEach((link) => {
      link.href = `mailto:${CONTACT_EMAIL}${subject}`;
    });
    document.querySelectorAll('.offer-card').forEach((card) => {
      card.classList.toggle('is-addressed', card === source);
    });
  };
  document.querySelectorAll('.offer-card__cta').forEach((link) => {
    link.addEventListener('click', () => {
      source = link.closest<HTMLElement>('.offer-card');
      updateService();
    });
  });
  document
    .querySelector('[data-clear-service]')
    ?.addEventListener('click', () => {
      source = null;
      updateService();
      // Le bouton disparaît : le focus revient à l'action stable la plus proche.
      document
        .querySelector<HTMLElement>('[data-contact-primary]')
        ?.focus({ preventScroll: true });
    });
  document.querySelectorAll('[data-intent]').forEach((button) => {
    button.addEventListener('click', () => {
      if (
        button.getAttribute('data-intent') !== 'mission' ||
        button.getAttribute('aria-pressed') !== 'true'
      ) {
        source = null;
        updateService();
      }
    });
  });
  onLocaleChange(() => {
    updateLens();
    updateService();
  });
}
