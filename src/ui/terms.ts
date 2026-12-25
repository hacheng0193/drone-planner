import { t } from '../i18n';
import type { KeyValueStorage } from '../storage/LocalProjectStore';
import { el } from '../util/dom';

/** Bump whenever the wording of the terms changes: everyone is then asked to agree again. */
export const TERMS_VERSION = '2026-12';

const ACCEPTED_KEY = 'dp:termsAccepted';
/** Numbered sections of the full text; each has a `terms.sN.title` and a `terms.sN.body` string. */
const SECTIONS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
const SUMMARY_POINTS = [1, 2, 3] as const;

/** True only when this version of the terms was agreed to on this device. */
export function hasAcceptedTerms(storage: Pick<KeyValueStorage, 'getItem'>): boolean {
  try {
    const raw = storage.getItem(ACCEPTED_KEY);
    if (!raw) return false;
    const record = JSON.parse(raw) as { version?: unknown };
    return record.version === TERMS_VERSION;
  } catch {
    // Unreadable storage or a damaged record: ask again rather than assume agreement.
    return false;
  }
}

/** Keeps which version was agreed to and when. The record never leaves this device. */
export function recordTermsAccepted(storage: Pick<KeyValueStorage, 'setItem'>, now: Date = new Date()): void {
  try {
    storage.setItem(ACCEPTED_KEY, JSON.stringify({ version: TERMS_VERSION, at: now.toISOString() }));
  } catch {
    // Storage refused: the agreement holds for this visit and is asked for again next time.
  }
}

/**
 * The terms of use. `ask()` puts them in front of everything and resolves only when the visitor
 * ticks the box and agrees; `view()` shows the same text to read again, with nothing to decide.
 */
export class TermsDialog {
  private readonly root = el('div', 'terms');
  private readonly card = el('div', 'terms-card');
  private readonly actions = el('div', 'terms-actions');
  private readonly agreeRow = el('label', 'terms-agree');
  private readonly check = el('input');
  private readonly declined = el('p', 'terms-declined', t('terms.declined'));
  private readonly held = new Map<HTMLElement, boolean>();
  private gate = false;

  constructor() {
    this.root.hidden = true;
    this.card.setAttribute('role', 'dialog');
    this.card.setAttribute('aria-modal', 'true');
    this.card.setAttribute('aria-labelledby', 'terms-title');
    this.card.tabIndex = -1;

    const title = el('h2', undefined, t('terms.title'));
    title.id = 'terms-title';
    const summary = el('ul', 'terms-summary');
    for (const i of SUMMARY_POINTS) summary.append(el('li', undefined, t(`terms.sum${i}`)));
    const text = el('div', 'terms-text');
    text.tabIndex = 0;
    text.setAttribute('role', 'region');
    text.setAttribute('aria-label', t('terms.fullText'));
    for (const i of SECTIONS) {
      text.append(el('h3', undefined, `${i}. ${t(`terms.s${i}.title`)}`), el('p', undefined, t(`terms.s${i}.body`)));
    }

    this.check.type = 'checkbox';
    this.agreeRow.append(this.check, el('span', undefined, t('terms.agreeCheck')));
    this.declined.hidden = true;
    this.declined.setAttribute('role', 'alert');

    this.card.append(
      title,
      el('p', 'terms-version', t('terms.version', { version: TERMS_VERSION })),
      el('p', 'terms-lead', t('terms.lead')),
      summary,
      text,
      this.agreeRow,
      this.declined,
      this.actions,
    );
    this.root.append(this.card);
    document.body.append(this.root);

    // While the terms are up nothing behind them may react: not the flight keys, not a shortcut.
    for (const type of ['keydown', 'keyup', 'keypress'] as const) {
      window.addEventListener(
        type,
        (e) => {
          if (this.root.hidden) return;
          if (!this.gate && type === 'keydown' && e.key === 'Escape') this.close();
          e.stopPropagation();
        },
        true,
      );
    }
  }

  /** Resolves once the visitor agrees. Declining leaves the terms up: there is no way past them. */
  ask(): Promise<void> {
    return new Promise((resolve) => {
      this.gate = true;
      this.check.checked = false;
      this.agreeRow.hidden = false;
      this.declined.hidden = true;
      const decline = this.button(t('terms.decline'), 'terms-secondary');
      const agree = this.button(t('terms.agree'), 'terms-primary');
      agree.disabled = true;
      this.check.onchange = () => {
        agree.disabled = !this.check.checked;
        if (this.check.checked) this.declined.hidden = true;
      };
      decline.addEventListener('click', () => {
        this.check.checked = false;
        agree.disabled = true;
        this.declined.hidden = false;
      });
      agree.addEventListener('click', () => {
        if (!this.check.checked) return;
        this.close();
        resolve();
      });
      this.actions.replaceChildren(decline, agree);
      this.open();
    });
  }

  /** The same text, to read again after agreeing. */
  view(): void {
    this.gate = false;
    this.agreeRow.hidden = true;
    this.declined.hidden = true;
    const close = this.button(t('terms.close'), 'terms-primary');
    close.addEventListener('click', () => this.close());
    this.actions.replaceChildren(close);
    this.open();
  }

  private button(label: string, className: string): HTMLButtonElement {
    const b = el('button', className, label);
    b.type = 'button';
    return b;
  }

  private open(): void {
    // Everything else on the page is out of reach of the pointer, the keyboard and assistive
    // technology until the dialog closes.
    for (const node of Array.from(document.body.children)) {
      if (node === this.root || !(node instanceof HTMLElement) || this.held.has(node)) continue;
      this.held.set(node, node.inert);
      node.inert = true;
    }
    this.root.hidden = false;
    this.card.querySelector('.terms-text')!.scrollTop = 0;
    this.card.focus();
  }

  private close(): void {
    this.root.hidden = true;
    for (const [node, was] of this.held) node.inert = was;
    this.held.clear();
  }
}
