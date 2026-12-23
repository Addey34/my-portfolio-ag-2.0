import { gsap } from 'gsap';
import type { SmoothScroll } from '@/core/SmoothScroll';
import { prefersReducedMotion } from '@/core/motion';
import { CONTACT_EMAIL } from '@/content/contact';
import { t } from '@/i18n';

/**
 * Correspondance : la lettre se déplie en formulaire, puis part par
 * `/api/contact`. Sans réponse du serveur, la saisie reste dans la page.
 */
export function initContactForm(scroll: SmoothScroll): void {
  const form = document.getElementById('contact-form');
  if (!(form instanceof HTMLFormElement)) return;

  const fields = form.querySelector('fieldset');
  const nameInput = form.querySelector('#contact-name');
  const emailInput = form.querySelector('#contact-email');
  const messageInput = form.querySelector('#contact-message');
  if (
    !(fields instanceof HTMLFieldSetElement) ||
    !(nameInput instanceof HTMLInputElement) ||
    !(emailInput instanceof HTMLInputElement) ||
    !(messageInput instanceof HTMLTextAreaElement)
  )
    return;

  const draft = form.closest('details');
  const toggle = draft?.querySelector('summary');
  const paper = toggle?.querySelector<HTMLElement>('.contact__paper');
  const label = toggle?.querySelector<HTMLElement>('.contact__form-open');
  const title = draft?.querySelector<HTMLElement>('.contact__draft-title');
  const letter = draft?.closest('.contact__letter');
  const intro = letter?.querySelector('.contact__intro');
  const around = Array.from(
    letter?.querySelectorAll<HTMLElement>(
      '.contact__intro, .contact__footer'
    ) ?? []
  );
  let motion: gsap.core.Timeline | undefined;

  const alignIntro = () => {
    if (!intro) return;
    const inset =
      parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) ||
      parseFloat(getComputedStyle(intro).scrollMarginTop);
    scroll.scrollTo(
      Math.round(scrollY + intro.getBoundingClientRect().top - inset),
      0,
      { immediate: true }
    );
  };

  // Mesurer les deux états du même bouton. Seule la surface change d'échelle.
  const expand = (open: boolean) => {
    if (!draft || !toggle || !paper || !label || !title) return;
    const before = paper.getBoundingClientRect();
    const origin = (open ? label : title).getBoundingClientRect();
    const positions = around.map((node) => node.getBoundingClientRect().top);
    motion?.progress(1);
    draft.open = open;
    toggle.focus({ preventScroll: true });
    const bounds = draft.getBoundingClientRect();
    // Garder le début de la lettre sous les commandes quand le formulaire grandit.
    if (
      intro &&
      (intro.getBoundingClientRect().top < 65 ||
        (open && bounds.bottom > innerHeight - 22))
    ) {
      alignIntro();
    } else if (!open) {
      toggle.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
    const after = paper.getBoundingClientRect();
    if (prefersReducedMotion() || !before.width || !after.width) return;
    const caption = open ? title : label;
    const target = caption.getBoundingClientRect();
    const duration = open ? 0.52 : 0.4;
    motion = gsap.timeline({ defaults: { duration, ease: 'power3.inOut' } });
    motion.fromTo(
      paper,
      {
        x: before.left - after.left,
        y: before.top - after.top,
        scaleX: before.width / after.width,
        scaleY: before.height / after.height,
      },
      { x: 0, y: 0, scaleX: 1, scaleY: 1, clearProps: 'transform' },
      0
    );
    motion.fromTo(
      caption,
      {
        x: origin.left - target.left,
        y: origin.top + origin.height / 2 - target.top - target.height / 2,
      },
      { x: 0, y: 0, clearProps: 'transform' },
      0
    );
    around.forEach((node, i) => {
      motion?.fromTo(
        node,
        { y: positions[i] - node.getBoundingClientRect().top },
        { y: 0, clearProps: 'transform' },
        0
      );
    });
    const items = open
      ? draft.querySelectorAll(
          '.contact__close-icon, .contact__context, .contact__fields > *'
        )
      : toggle.querySelectorAll('.contact__compose-icon');
    motion.fromTo(
      items,
      { opacity: 0, y: open ? 6 : 0 },
      {
        opacity: 1,
        y: 0,
        duration: 0.17,
        ease: 'power2.out',
        stagger: 0.032,
        clearProps: 'transform,opacity',
      },
      duration * 0.7
    );
  };
  toggle?.addEventListener('click', (event) => {
    if (!draft) return;
    event.preventDefault();
    expand(!draft.open);
  });
  draft?.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.isComposing || !draft.open) return;
    event.preventDefault();
    expand(false);
  });

  // La nature de la demande et la prestation précisent l’objet du courriel.
  type Intent = 'mission' | 'role' | 'other';
  let intent: Intent | null = null;
  const intentButtons = Array.from(
    form.querySelectorAll<HTMLButtonElement>('[data-intent]')
  );
  const selectIntent = (next: Intent | null): void => {
    intent = next;
    intentButtons.forEach((button) =>
      button.setAttribute(
        'aria-pressed',
        String(button.dataset.intent === next)
      )
    );
  };
  intentButtons.forEach((button) =>
    button.addEventListener('click', () => {
      const value = button.dataset.intent as Intent;
      selectIntent(intent === value ? null : value);
    })
  );
  // Les appels à l'action des solutions préparent le formulaire avant le défilement.
  document
    .querySelectorAll<HTMLAnchorElement>('[data-contact-intent]')
    .forEach((link) =>
      link.addEventListener('click', () => {
        selectIntent(link.dataset.contactIntent as Intent);
        if (draft) draft.open = true;
      })
    );

  const note = form.querySelector<HTMLElement>('.contact__form-note');
  if (!note) return;
  const status = (key: string) => {
    note.dataset.i18n = key;
    note.textContent = t(key);
  };
  form.addEventListener('input', () => {
    if (!fields.disabled && note.dataset.i18n !== 'contact.privacy')
      status('contact.privacy');
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (fields.disabled || !form.reportValidity()) return;
    const name = nameInput.value.trim();
    const email = emailInput.value.trim();
    const message = messageInput.value.trim();
    if (!name || !message) {
      status('contact.invalid');
      (name ? messageInput : nameInput).focus();
      return;
    }
    const subject = [
      t(intent ? `contact.subject.${intent}` : 'contact.subject'),
      form.dataset.serviceTitle,
    ]
      .filter(Boolean)
      .join(' / ');
    fields.disabled = true;
    status('contact.sending');
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, message, subject }),
        redirect: 'error',
        signal: AbortSignal.timeout(30000),
      });
      if (!response.ok) {
        status(
          response.status === 429
            ? 'contact.limited'
            : response.status === 400
              ? 'contact.invalid'
              : 'contact.failed'
        );
        return;
      }
      const result: unknown = await response.json();
      if (
        !result ||
        typeof result !== 'object' ||
        !('sent' in result) ||
        result.sent !== true
      ) {
        status('contact.failed');
        return;
      }
      form.reset();
      status('contact.sent');
    } catch {
      status('contact.failed');
    } finally {
      fields.disabled = false;
    }
  });
  fields.disabled = false;
}

/** L’adresse et le lien de messagerie restent indépendants du formulaire. */
export function initContactEmail(): void {
  const link = document.querySelector<HTMLAnchorElement>(
    '[data-contact-email]'
  );
  const copy = document.querySelector<HTMLButtonElement>('[data-copy-email]');
  if (link) {
    link.href = `mailto:${CONTACT_EMAIL}`;
    link.textContent = CONTACT_EMAIL;
  }
  let resetCopy = 0;
  copy?.addEventListener('click', async () => {
    let feedback = 'contact.copied';
    try {
      await navigator.clipboard.writeText(CONTACT_EMAIL);
    } catch {
      const selection = window.getSelection();
      if (!link || !selection) return;
      const range = document.createRange();
      range.selectNodeContents(link);
      selection.removeAllRanges();
      selection.addRange(range);
      feedback = 'contact.copy.manual';
    }
    copy.dataset.i18n = feedback;
    copy.textContent = t(feedback);
    window.clearTimeout(resetCopy);
    resetCopy = window.setTimeout(() => {
      copy.dataset.i18n = 'contact.copy';
      copy.textContent = t('contact.copy');
    }, 1800);
  });
}
