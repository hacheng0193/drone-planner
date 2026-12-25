/** One stroke-icon set for the whole UI, so buttons no longer depend on each platform's emoji font. */
const PATHS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>',
  bookmark: '<path d="M6 4h12v16l-6-4-6 4z"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  keyboard: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M17 10h.01M7 14h10"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8M12 17h.01"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.700l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>',
  coffee: '<path d="M5 9h12v5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5z"/><path d="M17 10h1.500a2.500 2.500 0 0 1 0 5H17M8 3v3M12 3v3"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  compress: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
  map: '<path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>',
  locate: '<circle cx="12" cy="12" r="6"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><circle cx="12" cy="12" r="1.500"/>',
  resize: '<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>',
  play: '<path d="M7 4.500v15l12-7.500z"/>',
  pause: '<path d="M7 5v14M17 5v14"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.500M12 19.500V22M2 12h2.500M19.500 12H22M4.900 4.900l1.800 1.800M17.300 17.300l1.800 1.800M4.900 19.100l1.800-1.800M17.300 6.700l1.800-1.800"/>',
  moon: '<path d="M20 14.500A8 8 0 1 1 9.500 4a6.500 6.500 0 0 0 10.500 10.500z"/>',
  home: '<path d="m4 11 8-7 8 7v9h-5v-6h-6v6H4z"/>',
  folder: '<path d="M3 6h6l2 2h10v11H3z"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.200 3 14.800 0 18M12 3c-3 3.200-3 14.800 0 18"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.500h.01"/>',
  plane: '<path d="m3 11 18-7-7 18-2.500-8z"/>',
  route: '<circle cx="6" cy="18" r="2.500"/><circle cx="18" cy="6" r="2.500"/><path d="M8.500 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.500"/>',
  drone:
    '<circle cx="5.500" cy="6.500" r="2.500"/><circle cx="18.500" cy="6.500" r="2.500"/><circle cx="5.500" cy="17.500" r="2.500"/><circle cx="18.500" cy="17.500" r="2.500"/><path d="M7.500 8.500 10 10.500M16.500 8.500 14 10.500M7.500 15.500 10 13.500M16.500 15.500 14 13.500"/><rect x="10" y="10" width="4" height="4" rx="1"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  unlock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.500-2"/>',
  chevronUp: '<path d="m6 15 6-6 6 6"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  turnLeft: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 6 6v5"/>',
  turnRight: '<path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0-6 6v5"/>',
  shadow: '<circle cx="9" cy="9" r="5"/><path d="M13.500 11.500A5 5 0 1 1 11.500 13.500"/><path d="m14 16 3 3M17 14l3 3"/>',
} as const;

export type IconName = keyof typeof PATHS;

export function iconSvg(name: IconName, size = 18): string {
  return `<svg class="icon" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${PATHS[name]}</svg>`;
}

/** An inline icon element; decorative, so the control it sits in still needs a text label or aria-label. */
export function icon(name: IconName, size = 18): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = 'icon-wrap';
  span.innerHTML = iconSvg(name, size);
  return span;
}

/** Sets a button's content to an icon plus an optional visible label (kept in its own span so CSS can hide it when space is short). */
export function setIconLabel(button: HTMLElement, name: IconName, label?: string, size = 18): void {
  const nodes: Node[] = [icon(name, size)];
  if (label !== undefined) {
    const text = document.createElement('span');
    text.className = 'label';
    text.textContent = label;
    nodes.push(text);
  }
  button.replaceChildren(...nodes);
}

/** The product mark: a drone seen from above inside a viewfinder corner frame. */
export const LOGO_SVG = `<svg class="logo" viewBox="0 0 32 32" width="26" height="26" aria-hidden="true" focusable="false">
  <rect width="32" height="32" rx="8" fill="#0f1720"/>
  <path d="M6 11V8a2 2 0 0 1 2-2h3M21 6h3a2 2 0 0 1 2 2v3M26 21v3a2 2 0 0 1-2 2h-3M11 26H8a2 2 0 0 1-2-2v-3" fill="none" stroke="#4cc2ff" stroke-width="1.800" stroke-linecap="round"/>
  <circle cx="11.500" cy="11.500" r="2.300" fill="none" stroke="#e8ecf1" stroke-width="1.500"/>
  <circle cx="20.500" cy="11.500" r="2.300" fill="none" stroke="#e8ecf1" stroke-width="1.500"/>
  <circle cx="11.500" cy="20.500" r="2.300" fill="none" stroke="#e8ecf1" stroke-width="1.500"/>
  <circle cx="20.500" cy="20.500" r="2.300" fill="none" stroke="#e8ecf1" stroke-width="1.500"/>
  <path d="m13.200 13.200 5.600 5.600M18.800 13.200l-5.600 5.600" stroke="#e8ecf1" stroke-width="1.500" stroke-linecap="round"/>
  <circle cx="16" cy="16" r="2.200" fill="#4cc2ff"/>
</svg>`;
