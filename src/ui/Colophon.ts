/**
 * Colophon : les choix techniques du site, dans un `<dialog>` natif.
 *
 * Le dialogue modal gère le piège de focus, son retour, Échap et l'inertie du
 * fond. Le module se charge seulement d'ouvrir et de fermer au clic sur le fond.
 * Les textes portent `data-i18n`.
 */
export class Colophon {
  private readonly dialog: HTMLDialogElement | null;

  constructor() {
    this.dialog = document.querySelector<HTMLDialogElement>('#colophon');
    if (!this.dialog || typeof this.dialog.showModal !== 'function') return;
    document
      .querySelectorAll<HTMLElement>('[data-colophon-open]')
      .forEach((trigger) =>
        trigger.addEventListener('click', () => this.open())
      );
    this.dialog
      .querySelector('[data-colophon-close]')
      ?.addEventListener('click', () => this.close());
    // Seul un clic hors du cadre (sur le fond) referme : la marge intérieure
    // du dialogue a elle aussi le dialogue pour cible.
    this.dialog.addEventListener('click', (event) => {
      if (event.target !== this.dialog || !this.dialog) return;
      const box = this.dialog.getBoundingClientRect();
      const outside =
        event.clientX < box.left ||
        event.clientX > box.right ||
        event.clientY < box.top ||
        event.clientY > box.bottom;
      if (outside) this.close();
    });
  }

  get available(): boolean {
    return Boolean(this.dialog && typeof this.dialog.showModal === 'function');
  }

  open(): void {
    if (!this.dialog || this.dialog.open || !this.available) return;
    this.dialog.showModal();
    this.dialog.scrollTop = 0;
  }

  close(): void {
    if (this.dialog?.open) this.dialog.close();
  }
}
