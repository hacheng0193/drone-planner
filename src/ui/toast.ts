import { el } from '../util/dom';

let host: HTMLElement | null = null;

export function toast(message: string, kind: 'info' | 'warn' = 'info', durationMs = 4000): void {
  if (!host) {
    host = el('div', 'toasts');
    document.body.append(host);
  }
  // A repeating failure (e.g. every autosave hitting a full disk) should not stack copies.
  if ([...host.children].some((c) => c.textContent === message)) return;
  const node = el('div', `toast ${kind}`, message);
  host.append(node);
  setTimeout(() => node.remove(), durationMs);
}

export function showFatal(title: string, detail: string): void {
  const box = el('div', 'fatal');
  box.append(el('h1', undefined, title), el('p', undefined, detail));
  document.body.replaceChildren(box);
}
