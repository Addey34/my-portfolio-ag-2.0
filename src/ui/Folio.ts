import { PROJECTS, PUBLIC_STUDIES } from '@/content/projects';
import { CONTACT_EMAIL } from '@/content/contact';
import { onLocaleChange, t } from '@/i18n';
import { TECH_NAMES, techMask } from '@/visual/journey/productTech';

/** Consulter les preuves sans déplacer le chapitre ni sa sculpture. */
function initCaseNotes(): void {
  if (
    typeof HTMLDialogElement === 'undefined' ||
    !HTMLDialogElement.prototype.showModal
  )
    return;
  for (const project of [...PROJECTS, ...PUBLIC_STUDIES]) {
    const section = document.getElementById(project.id);
    const outcome =
      section?.querySelector<HTMLElement>('.chapter__beat--outcome') ?? section;
    const ledger = outcome?.querySelector<HTMLElement>('.ledger');
    if (!outcome || !ledger) continue;
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'case-open';
    trigger.setAttribute('aria-haspopup', 'dialog');
    const dialog = document.createElement('dialog');
    dialog.className = 'case-notes';
    dialog.setAttribute('aria-modal', 'true');
    dialog.id = project.id + '-notes';
    dialog.setAttribute('data-lenis-prevent', '');
    trigger.setAttribute('aria-controls', dialog.id);
    const heading = document.createElement('h4');
    heading.id = dialog.id + '-title';
    dialog.setAttribute('aria-labelledby', heading.id);
    const close = document.createElement('button');
    close.type = 'button';
    close.autofocus = true;
    const bar = document.createElement('header');
    bar.append(heading, close);
    dialog.append(bar);
    const translate = () => {
      trigger.textContent = t('project.more') + ' →';
      heading.textContent = project.name + ' · ' + t('project.more');
      close.textContent = t('project.close');
    };
    translate();
    onLocaleChange(translate);
    trigger.addEventListener('click', () => {
      dialog.showModal();
      dialog.scrollTop = 0;
    });
    close.addEventListener('click', () => dialog.close());
    // Le dialogue rend le focus lui-même, sauf dans Safari : un bouton cliqué
    // n'y reçoit pas le focus. L'événement arrive en différé : ne rien reprendre
    // à ce qui aurait déjà été ouvert depuis.
    dialog.addEventListener('close', () => {
      if (document.activeElement === document.body)
        trigger.focus({ preventScroll: true });
    });
    dialog.addEventListener('click', (event) => {
      if (
        event.target === dialog &&
        event.clientX < dialog.getBoundingClientRect().left
      )
        dialog.close();
    });
    // Le détail se lit après l'action principale, dans la même rangée.
    const action = outcome.querySelector(
      ':is(.chapter__links, .study__links) a'
    );
    if (action) action.after(trigger);
    else ledger.before(trigger);
    ledger.before(dialog);
    dialog.append(ledger);
    const limit = section?.querySelector('.study__limit');
    if (limit) dialog.append(limit);
    const note = outcome.querySelector('.chapter__links .chapter__link-note');
    if (note) dialog.append(note);
  }
}

/** Fiche détaillée et choix de prestation dans le formulaire. */
export function initFolio(): void {
  initCaseNotes();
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
    window.dispatchEvent(
      new CustomEvent('stack-lens', {
        detail: {
          matches: families.map(
            (family) => family.dataset.lensMatch !== 'false'
          ),
          product: selected || null,
        },
      })
    );
    const lit = techMask(selected);
    const techs = TECH_NAMES.filter((_, index) => lit?.[index]).join(', ');
    if (status)
      status.textContent = selected
        ? `${count} ${t('folio.stack.status')} ${PROJECTS.find((project) => project.id === selected)?.name ?? ''}. ${t('folio.stack.techs')} ${techs}.`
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
  const address = document.querySelector<HTMLAnchorElement>(
    '[data-contact-email]'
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
    if (address) address.href = `mailto:${CONTACT_EMAIL}${subject}`;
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
        .querySelector<HTMLElement>('[data-intent="mission"]')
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
