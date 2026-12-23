/**
 * Écran d'attente : retiré après préparation initiale du héros (`world-settled`),
 * ou sur demande, après 12 s au plus tard, ou si la 3D est indisponible.
 */
export function initBootLoader(hasWorld: boolean): () => void {
  const loader = document.getElementById('boot-loader');
  if (!loader) return () => {};
  const skip = loader.querySelector<HTMLButtonElement>('[data-boot-skip]');
  const focusContent = () =>
    document.querySelector<HTMLAnchorElement>('.hero__cta--primary')?.focus();
  const dismiss = (): void => {
    if (loader.classList.contains('is-done')) return;
    const restoreFocus = loader.contains(document.activeElement);
    loader.classList.add('is-done');
    if (skip) skip.disabled = true;
    if (restoreFocus) focusContent();
    loader.setAttribute('aria-hidden', 'true');
    window.setTimeout(() => loader.remove(), 700);
  };
  // L'accès au HTML ne supprime ni la préparation 3D, ni sa fermeture automatique.
  if (skip) {
    skip.disabled = false;
    skip.addEventListener(
      'click',
      () => {
        dismiss();
        focusContent();
      },
      { once: true }
    );
  }
  if (!hasWorld) {
    dismiss();
    return dismiss;
  }
  // La première sculpture est construite, compilée et dessinée : elle peut paraître.
  window.addEventListener('world-settled', dismiss, { once: true });
  window.setTimeout(dismiss, 12000);
  return dismiss;
}
