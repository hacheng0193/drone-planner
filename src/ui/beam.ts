import { el } from '../util/dom';

/**
 * How the light sits on the element, after the Border beam types (https://libraries.dev/beam):
 * `line` travels along the bottom edge while the element is working; `pulse` breathes inside
 * the border of a button that should draw the eye.
 */
export type BeamKind = 'line' | 'pulse';

export interface Beam {
  setActive(on: boolean): void;
}

/**
 * Adds a light to the edge of `host`. The layers are decoration only (no pointer events, hidden
 * from assistive tech); state belongs on the control itself (`aria-busy`, a label).
 * The host must be positioned and have its own border radius; the styles live in styles.css.
 */
export function attachBeam(host: HTMLElement, kind: BeamKind, active = false): Beam {
  const layer = el('span', `beam beam-${kind}`);
  layer.setAttribute('aria-hidden', 'true');
  layer.append(el('i'));
  host.classList.add('has-beam');
  host.append(layer);
  const beam: Beam = {
    setActive(on) {
      layer.classList.toggle('on', on);
    },
  };
  beam.setActive(active);
  return beam;
}
