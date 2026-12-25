/**
 * Wires a button to a panel it opens: click toggles, Escape or a click elsewhere closes.
 * Returns a setter so the owner can open or close it too.
 */
export function attachPopover(button: HTMLElement, panel: HTMLElement, onOpen?: () => void): (open: boolean) => void {
  const setOpen = (open: boolean) => {
    if (open === !panel.hidden) return;
    if (open) onOpen?.();
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
  };
  panel.hidden = true;
  button.setAttribute('aria-expanded', 'false');
  if (panel.id) button.setAttribute('aria-controls', panel.id);
  button.addEventListener('click', () => {
    setOpen(panel.hidden);
    button.blur();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setOpen(false);
  });
  document.addEventListener('pointerdown', (e) => {
    const target = e.target as Node | null;
    if (panel.hidden || !target || panel.contains(target) || button.contains(target)) return;
    setOpen(false);
  });
  return setOpen;
}
